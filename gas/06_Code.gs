/**
 * 06_Code.gs
 * จุดเริ่มต้นของ Web App, การตรวจจับฐานข้อมูลคู่อัตโนมัติ, การเชื่อมความสัมพันธ์แบบ 3NF,
 * การจัดเก็บไฟล์แบบ Object Storage บน Drive, การเขียนชีตแบบกลุ่ม และการจัดการ Session
 */

var STORAGE_DOMAIN_CONFIG = {
  evidence: {
    domain: 'attendance',
    moduleFolder: 'evidences',
    partitionByDate: true,
    ownerFields: ['classroomId', 'studentId'],
    accessPolicy: 'role-scoped'
  },
  avatar: {
    domain: 'identity',
    moduleFolder: 'avatars',
    partitionByDate: false,
    ownerFields: ['entityId'],
    accessPolicy: 'authenticated-read'
  },
  report: {
    domain: 'reporting',
    moduleFolder: 'exports',
    partitionByDate: true,
    ownerFields: [],
    accessPolicy: 'teacher-admin'
  }
};

function getDataRevision_() {
  return PropertiesService.getScriptProperties().getProperty('DATA_REVISION') || '0';
}

function bumpDataRevision_() {
  var rev = String(Date.now());
  PropertiesService.getScriptProperties().setProperty('DATA_REVISION', rev);
  return rev;
}

function computeLiveFingerprint_(sysDb, setupStatus) {
  var sheetNames = ['Users', 'TeacherProfiles', 'Classrooms', 'Students', 'Attendance', 'Evidences', 'Settings', 'FileMetadata', 'PasswordResetRequests'];
  var chunks = [getDataRevision_(), JSON.stringify(setupStatus || {})];

  for (var i = 0; i < sheetNames.length; i++) {
    var sheet = sysDb.getSheetByName(sheetNames[i]);
    if (!sheet) {
      chunks.push(sheetNames[i] + ':MISSING');
      continue;
    }
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 1 || lastCol < 1) {
      chunks.push(sheetNames[i] + ':EMPTY');
      continue;
    }
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    chunks.push(sheetNames[i] + ':' + JSON.stringify(values));
  }

  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, chunks.join('|'), Utilities.Charset.UTF_8);
  return bytesToHex(digest);
}

function getSyncStatus() {
  var sysDb = getSystemDatabaseSafe_();
  syncDriveFileMetadataState_(sysDb);
  var setupStatus = getSetupStatus_();
  var fingerprint = computeLiveFingerprint_(sysDb, setupStatus);
  return {
    revision: getDataRevision_(),
    fingerprint: fingerprint,
    setupStatus: setupStatus
  };
}

function getSetupStatus_() {
  try {
    var sysDb = getSystemDatabaseSafe_();
    var users = readSheetObjects_(sysDb.getSheetByName('Users'));
    var primary = null;
    for (var i = 0; i < users.length; i++) {
      var u = users[i];
      var isPrimaryFlag = u.isPrimaryAccount === true || u.isPrimaryAccount === 'true' || u.isPrimaryAccount === 'TRUE';
      if (String(u.id) === 'u-primary' || isPrimaryFlag) {
        primary = u;
        break;
      }
    }
    if (!primary) {
      return { needsAccountSetup: true, passwordOnlyReset: false };
    }
    var hasHash = Boolean(String(primary.passwordHash || '').trim());
    var mustSet = primary.mustSetPassword === true || primary.mustSetPassword === 'true' || primary.mustSetPassword === 'TRUE';
    var hasIdentity = Boolean(String(primary.username || '').trim()) && Boolean(String(primary.fullName || '').trim());
    var needsSetup = !hasHash || mustSet;
    return {
      needsAccountSetup: needsSetup,
      passwordOnlyReset: needsSetup && hasIdentity,
      primaryUsername: hasIdentity ? String(primary.username) : '',
      primaryFullName: hasIdentity ? String(primary.fullName) : ''
    };
  } catch (e) {
    return { needsAccountSetup: true, passwordOnlyReset: false };
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return jsonResponse_({
    ok: true,
    service: 'student-attendance-api',
    revision: getDataRevision_()
  });
}

function getSetupStatus() {
  return getSetupStatus_();
}

function getResetPasswordContext(token) {
  return getResetPasswordContext_(token);
}

/**
 * ตรวจสอบสิทธิ์ผู้ใช้งานจาก sessionId สำหรับคำสั่งที่ต้องเข้าสู่ระบบ
 * @param {string} sessionId
 * @param {boolean=} requireAdmin
 * @return {{ ok: boolean, user?: Object, error?: string }}
 */
function authorizeApiSession_(sessionId, requireAdmin) {
  var sess = validateUserSession(sessionId);
  if (!sess || !sess.valid) {
    return { ok: false, error: 'UNAUTHORIZED' };
  }
  var sysDb = getSystemDatabaseSafe_();
  var users = readSheetObjects_(sysDb.getSheetByName('Users'));
  var actor = null;
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].id) === String(sess.userId) && String(users[i].status) === 'active') {
      actor = users[i];
      break;
    }
  }
  if (!actor) {
    return { ok: false, error: 'UNAUTHORIZED' };
  }
  if (requireAdmin) {
    var isPrimary = actor.isPrimaryAccount === true || String(actor.isPrimaryAccount).toLowerCase() === 'true' || String(actor.id) === 'u-primary';
    if (String(actor.roleKey) !== 'admin' && !isPrimary) {
      return { ok: false, error: 'FORBIDDEN' };
    }
  }
  return { ok: true, user: actor };
}

/**
 * จุดรับคำสั่ง API แบบ JSON จาก GitHub Pages Front-end
 * @param {GoogleAppsScript.Events.DoPost} e
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '{}';
    var body = JSON.parse(raw);
    var action = String((body && body.action) || '').trim();
    var args = (body && Array.isArray(body.args)) ? body.args : [];
    var sessionId = String((body && body.sessionId) || '').trim();

    if (!action) {
      return jsonResponse_({ ok: false, error: 'MISSING_ACTION' });
    }

    // กลุ่มคำสั่งสาธารณะ (Public endpoints)
    if (action === 'authenticateUser') {
      return jsonResponse_({ ok: true, data: authenticateUser(args[0], args[1]) });
    }
    if (action === 'getSyncStatus') {
      return jsonResponse_({ ok: true, data: getSyncStatus() });
    }
    if (action === 'getSetupStatus') {
      return jsonResponse_({ ok: true, data: getSetupStatus_() });
    }
    if (action === 'getInitialData') {
      return jsonResponse_({ ok: true, data: getInitialData() });
    }
    if (action === 'completePrimaryAccountSetup') {
      return jsonResponse_({ ok: true, data: completePrimaryAccountSetup(args[0]) });
    }
    if (action === 'requestPasswordReset') {
      return jsonResponse_({ ok: true, data: requestPasswordReset(args[0]) });
    }
    if (action === 'getResetPasswordContext') {
      return jsonResponse_({ ok: true, data: getResetPasswordContext_(args[0]) });
    }
    if (action === 'completeUserPasswordReset') {
      return jsonResponse_({ ok: true, data: completeUserPasswordReset(args[0]) });
    }
    if (action === 'validateUserSession') {
      return jsonResponse_({ ok: true, data: validateUserSession(args[0] || sessionId) });
    }
    if (action === 'invalidateUserSession') {
      return jsonResponse_({ ok: true, data: invalidateUserSession(args[0] || sessionId) });
    }

    // กลุ่มคำสั่งที่ต้องยืนยัน Session
    var adminActions = {
      saveUserRecord: true,
      toggleUserStatusRecord: true,
      saveClassroomRecord: true,
      saveStudentRecord: true,
      saveSystemSettings: true,
      approvePasswordResetRequest: true,
      rejectPasswordResetRequest: true,
      resetPrimaryAccountSetup: true
    };
    var auth = authorizeApiSession_(sessionId, Boolean(adminActions[action]));
    if (!auth.ok) {
      return jsonResponse_({ ok: false, error: auth.error });
    }

    var dispatch = {
      resetPrimaryAccountSetup: function () { return resetPrimaryAccountSetup(args[0] || sessionId); },
      getReportingData: function () { return getReportingData(args[0]); },
      triggerReportingSync: function () { return triggerReportingSync(); },
      saveAttendanceRecords: function () { return saveAttendanceRecords(args[0]); },
      saveEvidenceRecord: function () { return saveEvidenceRecord(args[0]); },
      updateEvidenceReview: function () { return updateEvidenceReview(args[0]); },
      saveUserRecord: function () { return saveUserRecord(args[0]); },
      toggleUserStatusRecord: function () { return toggleUserStatusRecord(args[0]); },
      saveClassroomRecord: function () { return saveClassroomRecord(args[0]); },
      saveStudentRecord: function () { return saveStudentRecord(args[0]); },
      saveSystemSettings: function () { return saveSystemSettings(args[0]); },
      createUserSession: function () { return createUserSession(args[0]); },
      approvePasswordResetRequest: function () { return approvePasswordResetRequest(args[0]); },
      rejectPasswordResetRequest: function () { return rejectPasswordResetRequest(args[0]); }
    };

    if (!dispatch[action]) {
      return jsonResponse_({ ok: false, error: 'UNKNOWN_ACTION:' + action });
    }
    return jsonResponse_({ ok: true, data: dispatch[action]() });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getSystemDatabaseSafe_() {
  var sysDb = createSystemDatabase();
  ensureSpreadsheetSchemas_(sysDb, SYSTEM_SCHEMAS);
  return sysDb;
}

function getReportingDatabaseSafe_() {
  var repDb = createReportingDatabase();
  ensureSpreadsheetSchemas_(repDb, REPORTING_SCHEMAS);
  return repDb;
}

function batchAppendRows_(sheet, rows) {
  if (!sheet || !rows || rows.length === 0) return;
  var startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
}

function buildRowByHeadersCode_(sheet, recordObj) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var row = [];
  for (var i = 0; i < headers.length; i++) {
    var colName = String(headers[i]);
    row.push(recordObj[colName] !== undefined ? recordObj[colName] : '');
  }
  return row;
}

function hexToBase64(hexStr) {
  var bytes = [];
  for (var i = 0; i < hexStr.length; i += 2) {
    bytes.push(parseInt(hexStr.substr(i, 2), 16));
  }
  return Utilities.base64Encode(bytes);
}

function bytesToHex(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    var h = b.toString(16);
    hex.push(h.length === 1 ? '0' + h : h);
  }
  return hex.join('');
}

function generateSecureRandomHex(byteLength) {
  var seed = Utilities.getUuid() + ':' + new Date().getTime() + ':' + Math.random();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed);
  return bytesToHex(digest).slice(0, (byteLength || 16) * 2);
}

function computePbkdf2HmacSha256(passwordStr, saltHex, iterations) {
  var iters = iterations || 10000;
  var passwordBytes = Utilities.newBlob(String(passwordStr)).getBytes();
  var saltBlockBytes = Utilities.base64Decode(hexToBase64(saltHex + '00000001'));

  var u = Utilities.computeHmacSha256Signature(saltBlockBytes, passwordBytes);
  var t = [];
  for (var k = 0; k < u.length; k++) {
    t.push(u[k]);
  }

  for (var i = 2; i <= iters; i++) {
    u = Utilities.computeHmacSha256Signature(u, passwordBytes);
    for (var j = 0; j < t.length; j++) {
      t[j] = t[j] ^ u[j];
    }
  }

  return saltHex + '$' + iters + '$' + bytesToHex(t);
}

function constantTimeEqual_(a, b) {
  var strA = String(a || '');
  var strB = String(b || '');
  var diff = strA.length ^ strB.length;
  var len = Math.max(strA.length, strB.length);
  for (var i = 0; i < len; i++) {
    var ca = i < strA.length ? strA.charCodeAt(i) : 0;
    var cb = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function verifyPbkdf2Password_(plainPassword, storedHash) {
  var parts = String(storedHash || '').split('$');
  if (parts.length !== 3) return false;
  var saltHex = parts[0];
  var iterations = parseInt(parts[1], 10);
  if (!saltHex || !iterations || isNaN(iterations)) return false;
  var candidate = computePbkdf2HmacSha256(plainPassword, saltHex, iterations);
  return constantTimeEqual_(candidate, storedHash);
}

function writeAuditLog_(sysDb, actorUserId, action, targetType, targetId, details, status) {
  try {
    var sheet = sysDb.getSheetByName('AuditLogs');
    if (!sheet) return;
    var row = buildRowByHeadersCode_(sheet, {
      id: 'aud_' + Utilities.getUuid(),
      timestamp: new Date().toISOString(),
      actorUserId: actorUserId || 'anonymous',
      action: action,
      targetType: targetType,
      targetId: targetId || '',
      details: details || '',
      status: status || 'SUCCESS'
    });
    batchAppendRows_(sheet, [row]);
  } catch (e) {
    setupLogger('WARN', 'บันทึก AuditLogs ไม่สำเร็จ', String(e));
  }
}

function getOrCreateChildFolder_(parentFolder, name) {
  var safeName = String(name || 'general').replace(/[\/\\:*?"<>|]/g, '_');
  var iter = parentFolder.getFoldersByName(safeName);
  while (iter.hasNext()) {
    var f = iter.next();
    if (!f.isTrashed()) return f;
  }
  return parentFolder.createFolder(safeName);
}

function resolveStorageTargetFolder_(entityType, context, yearMonth) {
  var cfg = STORAGE_DOMAIN_CONFIG[entityType] || {
    domain: 'shared',
    moduleFolder: String(entityType || 'files'),
    partitionByDate: true,
    ownerFields: ['entityId']
  };

  var segments = [cfg.domain, cfg.moduleFolder];
  if (cfg.partitionByDate && yearMonth) {
    segments.push(yearMonth);
  }
  if (cfg.ownerFields && cfg.ownerFields.length > 0) {
    for (var i = 0; i < cfg.ownerFields.length; i++) {
      var field = cfg.ownerFields[i];
      var val = context && context[field] ? String(context[field]) : '';
      if (val) segments.push(val);
    }
  }

  var rootFolder = getOrCreateRootFolder_();
  var currentFolder = getOrCreateStorageFolder_(rootFolder);
  for (var s = 0; s < segments.length; s++) {
    currentFolder = getOrCreateChildFolder_(currentFolder, segments[s]);
  }

  return {
    domain: cfg.domain,
    folder: currentFolder,
    storagePath: 'Storage/' + segments.join('/')
  };
}

function cleanupEmptyStorageFolders_(folder) {
  if (!folder) return;
  var subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    var sub = subFolders.next();
    if (!sub.isTrashed()) {
      cleanupEmptyStorageFolders_(sub);
      var hasFiles = sub.getFiles().hasNext();
      var hasSubs = sub.getFolders().hasNext();
      if (!hasFiles && !hasSubs) {
        sub.setTrashed(true);
      }
    }
  }
}

function computeSha256Hex_(bytes) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  return digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function getExtensionFromMime_(mimeType, originalFileName) {
  if (originalFileName && originalFileName.indexOf('.') !== -1) {
    return originalFileName.split('.').pop().toLowerCase();
  }
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  if (mimeType === 'image/svg+xml') return 'svg';
  if (mimeType === 'application/pdf') return 'pdf';
  return 'jpg';
}

function storeObjectInDriveStorage_(sysDb, blob, entityType, entityId, originalFileName, legacyUrl, ownerContext) {
  var bytes = blob.getBytes();
  var checksum = computeSha256Hex_(bytes);
  var nowStr = new Date().toISOString();
  var yearMonth = nowStr.slice(0, 7);
  var fmdSheet = sysDb.getSheetByName('FileMetadata');
  var existingMeta = readSheetObjects_(fmdSheet);

  for (var i = 0; i < existingMeta.length; i++) {
    var m = existingMeta[i];
    if (
      String(m.checksum) === checksum &&
      String(m.entityType) === String(entityType) &&
      String(m.status) === 'active' &&
      m.driveFileId
    ) {
      try {
        var existingFile = DriveApp.getFileById(String(m.driveFileId));
        if (!existingFile.isTrashed()) {
          return {
            fileId: String(m.id),
            driveFileId: String(m.driveFileId),
            thumbnailUrl: String(m.thumbnailUrl || ('https://drive.google.com/thumbnail?id=' + m.driveFileId + '&sz=w1200')),
            storagePath: String(m.storagePath || ''),
            checksum: checksum
          };
        }
      } catch (e) {
        // ไม่สามารถเข้าถึงไฟล์เดิมได้ ดำเนินการอัปโหลดไฟล์ใหม่
      }
    }
  }

  var context = ownerContext || {};
  context.entityId = entityId;
  var resolvedTarget = resolveStorageTargetFolder_(entityType, context, yearMonth);

  var ext = getExtensionFromMime_(blob.getContentType(), originalFileName);
  var physicalName = Utilities.getUuid() + '.' + ext;
  blob.setName(physicalName);

  var createdFile = resolvedTarget.folder.createFile(blob);
  var driveFileId = createdFile.getId();
  var fileId = 'fmd_' + Utilities.getUuid();
  var thumbnailUrl = 'https://drive.google.com/thumbnail?id=' + driveFileId + '&sz=w1200';

  try {
    batchAppendRows_(fmdSheet, [[
      fileId,
      resolvedTarget.domain,
      entityType,
      entityId,
      resolvedTarget.storagePath + '/' + physicalName,
      resolvedTarget.folder.getId(),
      originalFileName,
      physicalName,
      blob.getContentType(),
      bytes.length,
      checksum,
      yearMonth,
      driveFileId,
      thumbnailUrl,
      'active',
      '',
      legacyUrl || '',
      nowStr
    ]]);
  } catch (metaErr) {
    createdFile.setTrashed(true);
    throw metaErr;
  }

  return {
    fileId: fileId,
    driveFileId: driveFileId,
    thumbnailUrl: thumbnailUrl,
    storagePath: resolvedTarget.storagePath + '/' + physicalName,
    checksum: checksum
  };
}

function syncDriveFileMetadataState_(sysDb) {
  var fmdSheet = sysDb.getSheetByName('FileMetadata');
  var rows = readSheetObjects_(fmdSheet);
  if (rows.length === 0) return {};

  var activeByFileId = {};
  var changed = false;
  var nowStr = new Date().toISOString();

  var out = rows.map(function (m) {
    var id = String(m.id || '');
    var fid = String(m.driveFileId || '');
    var status = String(m.status || 'active');
    var deletedAt = String(m.deletedAt || '');

    if (fid) {
      try {
        var f = DriveApp.getFileById(fid);
        var trashed = f.isTrashed();
        if (trashed && status !== 'deleted') {
          status = 'deleted';
          deletedAt = nowStr;
          changed = true;
        } else if (!trashed && status === 'deleted') {
          status = 'active';
          deletedAt = '';
          changed = true;
        }
      } catch (e) {
        if (status !== 'deleted') {
          status = 'deleted';
          deletedAt = nowStr;
          changed = true;
        }
      }
    }

    if (status === 'active' && id && fid) {
      activeByFileId[id] = {
        originalFileName: String(m.originalFileName || ''),
        mimeType: String(m.mimeType || ''),
        sizeBytes: Number(m.sizeBytes || 0),
        thumbnailUrl: String(m.thumbnailUrl || ('https://drive.google.com/thumbnail?id=' + fid + '&sz=w1200'))
      };
    }

    return [
      id, m.domain || 'attendance', m.entityType, m.entityId, m.storagePath || '',
      m.folderId || '', m.originalFileName || '', m.physicalFileName || '',
      m.mimeType, m.sizeBytes, m.checksum, m.yearMonth, fid,
      m.thumbnailUrl || '', status, deletedAt, m.legacyUrl || '',
      m.uploadedAt || nowStr
    ];
  });

  if (changed) {
    replaceSheetRows_(fmdSheet, out);
  }
  return activeByFileId;
}

function migrateLegacyImages() {
  var sysDb = getSystemDatabaseSafe_();
  var evdSheet = sysDb.getSheetByName('Evidences');
  var students = readSheetObjects_(sysDb.getSheetByName('Students'));
  var studentClassMap = {};
  for (var s = 0; s < students.length; s++) {
    studentClassMap[String(students[s].id)] = String(students[s].classroomId || '');
  }

  var rows = readSheetObjects_(evdSheet);
  var migratedCount = 0;
  var out = [];

  for (var i = 0; i < rows.length; i++) {
    var e = rows[i];
    if (!e.fileId && e.legacyUrl) {
      try {
        var urlStr = String(e.legacyUrl);
        var blob = null;
        if (urlStr.indexOf('base64,') !== -1) {
          var b64 = urlStr.split('base64,')[1];
          blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', 'migrated.jpg');
        } else if (urlStr.indexOf('http') === 0) {
          var resp = UrlFetchApp.fetch(urlStr, { muteHttpExceptions: true });
          if (resp.getResponseCode() === 200) {
            blob = resp.getBlob();
          }
        }
        if (blob) {
          var stored = storeObjectInDriveStorage_(
            sysDb,
            blob,
            'evidence',
            String(e.id),
            'migrated.jpg',
            urlStr,
            { classroomId: studentClassMap[String(e.studentId)] || '', studentId: e.studentId }
          );
          e.fileId = stored.fileId;
          migratedCount++;
        }
      } catch (err) {
        setupLogger('WARN', 'Legacy migration skipped for evidence ' + e.id, String(err));
      }
    }
    out.push([
      e.id, e.studentId, e.targetDate, e.type, e.reason, e.fileId || '',
      e.imageKey || '', e.status, e.submittedAt, e.reviewedBy || '',
      e.reviewedAt || '', e.reviewerNote || ''
    ]);
  }

  if (migratedCount > 0) {
    replaceSheetRows_(evdSheet, out);
  }
  return { success: true, migratedCount: migratedCount };
}

function getInitialData() {
  var sysDb = getSystemDatabaseSafe_();
  var activeFilesById = syncDriveFileMetadataState_(sysDb);

  var settingsRows = readSheetObjects_(sysDb.getSheetByName('Settings'));
  var settingsObj = null;
  if (settingsRows.length > 0) {
    settingsObj = {};
    for (var i = 0; i < settingsRows.length; i++) {
      var k = String(settingsRows[i].key);
      try {
        settingsObj[k] = JSON.parse(String(settingsRows[i].value));
      } catch (e) {
        settingsObj[k] = settingsRows[i].value;
      }
    }
  }

  var teacherProfiles = readSheetObjects_(sysDb.getSheetByName('TeacherProfiles'));
  var studentsRaw = readSheetObjects_(sysDb.getSheetByName('Students'));

  var teacherClassMap = {};
  for (var tp = 0; tp < teacherProfiles.length; tp++) {
    teacherClassMap[String(teacherProfiles[tp].userId)] = String(teacherProfiles[tp].classroomId || '');
  }

  var userStudentMap = {};
  var studentClassMap = {};
  for (var sr = 0; sr < studentsRaw.length; sr++) {
    var stId = String(studentsRaw[sr].id);
    var stCls = String(studentsRaw[sr].classroomId || '');
    studentClassMap[stId] = stCls;
    if (studentsRaw[sr].userId) {
      userStudentMap[String(studentsRaw[sr].userId)] = {
        studentId: stId,
        classroomId: stCls
      };
    }
  }

  var users = readSheetObjects_(sysDb.getSheetByName('Users')).map(function (u) {
    var uid = String(u.id);
    var linkedStudent = userStudentMap[uid];
    var linkedClassroom = linkedStudent ? linkedStudent.classroomId : teacherClassMap[uid];
    return {
      id: uid,
      username: String(u.username),
      password: '',
      fullName: String(u.fullName),
      email: u.email ? String(u.email) : undefined,
      role: String(u.roleKey),
      status: String(u.status),
      classroomId: linkedClassroom || undefined,
      studentId: linkedStudent ? linkedStudent.studentId : undefined,
      avatarKey: String(u.avatarKey || 'student_01'),
      isPrimaryAccount: u.isPrimaryAccount === true || String(u.isPrimaryAccount).toLowerCase() === 'true' || uid === 'u-primary'
    };
  });

  var classrooms = readSheetObjects_(sysDb.getSheetByName('Classrooms')).map(function (c) {
    return {
      id: String(c.id),
      name: String(c.name),
      gradeLevel: String(c.gradeLevel),
      advisorName: String(c.advisorName)
    };
  });

  var students = studentsRaw.map(function (s) {
    return {
      id: String(s.id),
      studentCode: String(s.studentCode),
      fullName: String(s.fullName),
      classroomId: String(s.classroomId),
      avatarKey: String(s.avatarKey || 'student_01')
    };
  });

  var attendanceRecords = readSheetObjects_(sysDb.getSheetByName('Attendance')).map(function (a) {
    var sId = String(a.studentId);
    return {
      id: String(a.id),
      studentId: sId,
      classroomId: studentClassMap[sId] || '',
      date: String(a.date),
      time: String(a.time),
      status: String(a.status),
      note: String(a.note || ''),
      recordedBy: String(a.recordedBy || '')
    };
  });

  var evidences = readSheetObjects_(sysDb.getSheetByName('Evidences')).map(function (e) {
    var sId = String(e.studentId);
    var fileId = e.fileId ? String(e.fileId) : '';
    var fileMeta = fileId ? activeFilesById[fileId] : null;
    return {
      id: String(e.id),
      studentId: sId,
      classroomId: studentClassMap[sId] || '',
      targetDate: String(e.targetDate),
      type: String(e.type),
      reason: String(e.reason),
      notifyEmail: e.notifyEmail ? String(e.notifyEmail) : undefined,
      fileName: fileMeta ? fileMeta.originalFileName : '',
      fileMimeType: fileMeta ? fileMeta.mimeType : '',
      fileSizeBytes: fileMeta ? fileMeta.sizeBytes : 0,
      fileDataUrl: fileMeta ? fileMeta.thumbnailUrl : undefined,
      imageKey: e.imageKey ? String(e.imageKey) : undefined,
      status: String(e.status),
      submittedAt: String(e.submittedAt),
      reviewedBy: e.reviewedBy ? String(e.reviewedBy) : undefined,
      reviewedAt: e.reviewedAt ? String(e.reviewedAt) : undefined,
      reviewerNote: String(e.reviewerNote || '')
    };
  });

  var resetSheet = sysDb.getSheetByName('PasswordResetRequests');
  var passwordResetRequests = resetSheet
    ? readSheetObjects_(resetSheet).map(function (r) {
        return {
          id: String(r.id),
          userId: String(r.userId),
          username: String(r.username),
          fullName: String(r.fullName),
          email: String(r.email || ''),
          roleKey: String(r.roleKey),
          status: String(r.status),
          requestedAt: String(r.requestedAt || ''),
          reviewedBy: r.reviewedBy ? String(r.reviewedBy) : undefined,
          reviewedAt: r.reviewedAt ? String(r.reviewedAt) : undefined,
          reviewerNote: String(r.reviewerNote || ''),
          completedAt: r.completedAt ? String(r.completedAt) : undefined
        };
      })
    : [];

  var setupStatus = getSetupStatus_();
  var fingerprint = computeLiveFingerprint_(sysDb, setupStatus);

  return {
    settings: settingsObj,
    users: users,
    classrooms: classrooms,
    students: students,
    attendanceRecords: attendanceRecords,
    evidences: evidences,
    passwordResetRequests: passwordResetRequests,
    setupStatus: setupStatus,
    revision: getDataRevision_(),
    fingerprint: fingerprint
  };
}

function getReportingData(filters) {
  var repDb = getReportingDatabaseSafe_();
  var daily = readSheetObjects_(repDb.getSheetByName('DailyAttendanceSummary'));
  var student = readSheetObjects_(repDb.getSheetByName('StudentAttendanceSummary'));
  var evidence = readSheetObjects_(repDb.getSheetByName('EvidenceAnalytics'));

  if (daily.length === 0 && student.length === 0) {
    syncReportingDatabase();
    daily = readSheetObjects_(repDb.getSheetByName('DailyAttendanceSummary'));
    student = readSheetObjects_(repDb.getSheetByName('StudentAttendanceSummary'));
    evidence = readSheetObjects_(repDb.getSheetByName('EvidenceAnalytics'));
  }

  var f = filters || {};
  if (f.classroomId && f.classroomId !== 'all') {
    daily = daily.filter(function (d) { return String(d.classroomId) === String(f.classroomId); });
    student = student.filter(function (s) { return String(s.classroomId) === String(f.classroomId); });
    evidence = evidence.filter(function (e) { return String(e.classroomId) === String(f.classroomId); });
  }
  if (f.startDate) {
    daily = daily.filter(function (d) { return String(d.date) >= String(f.startDate); });
  }
  if (f.endDate) {
    daily = daily.filter(function (d) { return String(d.date) <= String(f.endDate); });
  }

  var lastSyncedAt = PropertiesService.getScriptProperties().getProperty(
    SETUP_CONSTANTS.PROP_KEYS.DATABASE_LAST_SYNC_AT
  ) || '';

  return {
    dailySummary: daily,
    studentSummary: student,
    evidenceAnalytics: evidence,
    lastSyncedAt: lastSyncedAt
  };
}

function triggerReportingSync() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    return syncReportingDatabase();
  } finally {
    lock.releaseLock();
  }
}

function saveAttendanceRecords(records) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = getSystemDatabaseSafe_();
    var sheet = sysDb.getSheetByName('Attendance');
    var existing = readSheetObjects_(sheet);
    var keySet = {};
    for (var i = 0; i < records.length; i++) {
      keySet[records[i].date + '|' + records[i].studentId] = true;
    }

    var kept = [];
    for (var j = 0; j < existing.length; j++) {
      var rec = existing[j];
      var k = rec.date + '|' + rec.studentId;
      if (!keySet[k]) {
        kept.push([
          rec.id, rec.studentId, rec.date, rec.time,
          rec.status, rec.note || '', rec.recordedBy || ''
        ]);
      }
    }
    for (var m = 0; m < records.length; m++) {
      var r = records[m];
      kept.push([
        r.id, r.studentId, r.date, r.time,
        r.status, r.note || '', r.recordedBy || ''
      ]);
    }
    replaceSheetRows_(sheet, kept);
    syncReportingDatabase();
    bumpDataRevision_();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function saveEvidenceRecord(record) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = getSystemDatabaseSafe_();
    var sheet = sysDb.getSheetByName('Evidences');
    var fileId = '';

    if (record.fileDataUrl && record.fileDataUrl.indexOf('base64,') !== -1) {
      var b64 = record.fileDataUrl.split('base64,')[1];
      var decoded = Utilities.base64Decode(b64);
      var blob = Utilities.newBlob(decoded, record.fileMimeType, record.fileName);
      var stored = storeObjectInDriveStorage_(
        sysDb,
        blob,
        'evidence',
        record.id,
        record.fileName,
        '',
        { classroomId: record.classroomId, studentId: record.studentId }
      );
      fileId = stored.fileId;
    }

    batchAppendRows_(sheet, [buildRowByHeadersCode_(sheet, {
      id: record.id,
      studentId: record.studentId,
      targetDate: record.targetDate,
      type: record.type,
      reason: record.reason,
      notifyEmail: record.notifyEmail || '',
      fileId: fileId,
      imageKey: record.imageKey || '',
      status: record.status,
      submittedAt: record.submittedAt,
      reviewedBy: '',
      reviewedAt: '',
      reviewerNote: ''
    })]);
    notifyEvidenceSubmitted_(sysDb, record);
    syncReportingDatabase();
    bumpDataRevision_();
    return { success: true, fileId: fileId };
  } finally {
    lock.releaseLock();
  }
}

function updateEvidenceReview(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = getSystemDatabaseSafe_();
    var sheet = sysDb.getSheetByName('Evidences');
    var rows = readSheetObjects_(sheet);
    var reviewedRow = null;
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var e = rows[i];
      if (String(e.id) === String(payload.evidenceId)) {
        e.status = payload.status;
        e.reviewerNote = payload.reviewerNote;
        e.reviewedBy = payload.reviewedBy;
        e.reviewedAt = payload.reviewedAt;
        reviewedRow = e;
      }
      out.push(buildRowByHeadersCode_(sheet, {
        id: e.id,
        studentId: e.studentId,
        targetDate: e.targetDate,
        type: e.type,
        reason: e.reason,
        notifyEmail: e.notifyEmail || '',
        fileId: e.fileId || '',
        imageKey: e.imageKey || '',
        status: e.status,
        submittedAt: e.submittedAt,
        reviewedBy: e.reviewedBy || '',
        reviewedAt: e.reviewedAt || '',
        reviewerNote: e.reviewerNote || ''
      }));
    }
    replaceSheetRows_(sheet, out);
    if (reviewedRow) {
      notifyEvidenceReviewed_(sysDb, reviewedRow);
    }
    syncReportingDatabase();
    bumpDataRevision_();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function buildRbacMatrixRows_(rpSheet, singleUserFullAccess) {
  var matrix = [
    { roleKey: 'admin', permissionKey: 'users', allowed: true },
    { roleKey: 'admin', permissionKey: 'roster', allowed: true },
    { roleKey: 'admin', permissionKey: 'settings', allowed: true },
    { roleKey: 'admin', permissionKey: 'dashboard', allowed: Boolean(singleUserFullAccess) },
    { roleKey: 'admin', permissionKey: 'checkIn', allowed: Boolean(singleUserFullAccess) },
    { roleKey: 'admin', permissionKey: 'evidences', allowed: Boolean(singleUserFullAccess) },
    { roleKey: 'admin', permissionKey: 'reports', allowed: Boolean(singleUserFullAccess) },
    { roleKey: 'teacher', permissionKey: 'dashboard', allowed: true },
    { roleKey: 'teacher', permissionKey: 'checkIn', allowed: true },
    { roleKey: 'teacher', permissionKey: 'evidences', allowed: true },
    { roleKey: 'teacher', permissionKey: 'reports', allowed: true },
    { roleKey: 'student', permissionKey: 'overview', allowed: true },
    { roleKey: 'student', permissionKey: 'history', allowed: true },
    { roleKey: 'student', permissionKey: 'myEvidences', allowed: true }
  ];
  return matrix.map(function (m) {
    return buildRowByHeadersCode_(rpSheet, m);
  });
}

function hasRbacPermission_(sysDb, roleKey, permissionKey) {
  var rows = readSheetObjects_(sysDb.getSheetByName('RolePermissions'));
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].roleKey) === String(roleKey) && String(rows[i].permissionKey) === String(permissionKey)) {
      return rows[i].allowed === true || rows[i].allowed === 'true' || rows[i].allowed === 'TRUE';
    }
  }
  return false;
}

function completePrimaryAccountSetup(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var status = getSetupStatus_();
    if (!status.needsAccountSetup) {
      return { success: false, errorCode: 'SETUP_ALREADY_COMPLETED' };
    }

    var password = String((payload && payload.password) || '');
    var username = status.passwordOnlyReset
      ? String(status.primaryUsername || '').trim()
      : String((payload && payload.username) || '').trim();
    var fullName = status.passwordOnlyReset
      ? String(status.primaryFullName || '').trim()
      : String((payload && payload.fullName) || '').trim();
    if (!username || !fullName || password.length < 8) {
      return { success: false, errorCode: 'INVALID_INPUT' };
    }

    var sysDb = getSystemDatabaseSafe_();
    var usersSheet = sysDb.getSheetByName('Users');
    var rows = readSheetObjects_(usersSheet);
    var nowStr = new Date().toISOString();
    var passwordHash = computePbkdf2HmacSha256(password, generateSecureRandomHex(16), 10000);

    var found = false;
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var u = rows[i];
      if (String(u.id) === 'u-primary') {
        found = true;
        out.push(buildRowByHeadersCode_(usersSheet, {
          id: 'u-primary',
          username: username,
          passwordHash: passwordHash,
          fullName: fullName,
          roleKey: 'admin',
          status: 'active',
          avatarKey: u.avatarKey || 'admin_01',
          createdAt: u.createdAt || nowStr,
          updatedAt: nowStr,
          mustSetPassword: false,
          isPrimaryAccount: true
        }));
      } else {
        out.push(buildRowByHeadersCode_(usersSheet, {
          id: u.id,
          username: u.username,
          passwordHash: u.passwordHash,
          fullName: u.fullName,
          email: u.email || '',
          roleKey: u.roleKey,
          status: u.status,
          avatarKey: u.avatarKey || '',
          createdAt: u.createdAt || nowStr,
          updatedAt: u.updatedAt || nowStr,
          mustSetPassword: Boolean(u.mustSetPassword),
          isPrimaryAccount: Boolean(u.isPrimaryAccount)
        }));
      }
    }

    if (!found) {
      out.unshift(buildRowByHeadersCode_(usersSheet, {
        id: 'u-primary',
        username: username,
        passwordHash: passwordHash,
        fullName: fullName,
        roleKey: 'admin',
        status: 'active',
        avatarKey: 'admin_01',
        createdAt: nowStr,
        updatedAt: nowStr,
        mustSetPassword: false,
        isPrimaryAccount: true
      }));
    }

    replaceSheetRows_(usersSheet, out);

    // ตั้งค่าเมทริกซ์สิทธิ์ RBAC เริ่มต้นเมื่อตั้งค่าบัญชีหลักครั้งแรก
    var rpSheet = sysDb.getSheetByName('RolePermissions');
    replaceSheetRows_(rpSheet, buildRbacMatrixRows_(rpSheet, false));

    var sessionId = 'sess_' + Utilities.getUuid();
    var expires = new Date(new Date().getTime() + 24 * 60 * 60 * 1000);
    var sessSheet = sysDb.getSheetByName('Sessions');
    batchAppendRows_(sessSheet, [buildRowByHeadersCode_(sessSheet, {
      sessionId: sessionId,
      userId: 'u-primary',
      roleKey: 'admin',
      createdAt: nowStr,
      expiresAt: expires.toISOString(),
      isActive: true
    })]);

    writeAuditLog_(sysDb, 'u-primary', 'PRIMARY_ACCOUNT_SETUP', 'Users', 'u-primary', username, 'SUCCESS');
    bumpDataRevision_();

    return {
      success: true,
      sessionId: sessionId,
      user: {
        id: 'u-primary',
        username: username,
        password: '',
        fullName: fullName,
        role: 'admin',
        status: 'active',
        avatarKey: 'admin_01'
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function resetPrimaryAccountSetup(sessionId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sessionCheck = validateUserSession(sessionId);
    if (!sessionCheck.valid) {
      return { success: false, errorCode: 'UNAUTHORIZED' };
    }

    var sysDb = getSystemDatabaseSafe_();
    if (!hasRbacPermission_(sysDb, sessionCheck.role, 'settings')) {
      writeAuditLog_(sysDb, sessionCheck.userId, 'PRIMARY_ACCOUNT_RESET_DENIED', 'Users', 'u-primary', 'ไม่มีสิทธิ์รีเซ็ต', 'DENIED');
      return { success: false, errorCode: 'FORBIDDEN' };
    }

    var usersSheet = sysDb.getSheetByName('Users');
    var rows = readSheetObjects_(usersSheet);
    var nowStr = new Date().toISOString();
    var out = rows.map(function (u) {
      var isPrimary = String(u.id) === 'u-primary';
      return buildRowByHeadersCode_(usersSheet, {
        id: u.id,
        username: u.username,
        passwordHash: isPrimary ? '' : u.passwordHash,
        fullName: u.fullName,
        roleKey: u.roleKey,
        status: u.status,
        avatarKey: u.avatarKey || '',
        createdAt: u.createdAt || nowStr,
        updatedAt: isPrimary ? nowStr : (u.updatedAt || nowStr),
        mustSetPassword: isPrimary ? true : Boolean(u.mustSetPassword),
        isPrimaryAccount: Boolean(u.isPrimaryAccount)
      });
    });
    replaceSheetRows_(usersSheet, out);

    // ยกเลิก Session ทั้งหมดที่ใช้งานอยู่เพื่อบังคับเข้าหน้าตั้งค่าบัญชีหลัก
    var sessSheet = sysDb.getSheetByName('Sessions');
    var sessRows = readSheetObjects_(sessSheet);
    var sessOut = sessRows.map(function (s) {
      return buildRowByHeadersCode_(sessSheet, {
        sessionId: s.sessionId,
        userId: s.userId,
        roleKey: s.roleKey,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        isActive: false
      });
    });
    replaceSheetRows_(sessSheet, sessOut);

    writeAuditLog_(sysDb, sessionCheck.userId, 'PRIMARY_ACCOUNT_RESET', 'Users', 'u-primary', 'รีเซ็ตบัญชีหลักเริ่มต้น', 'SUCCESS');
    bumpDataRevision_();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function authenticateUser(username, password) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = getSystemDatabaseSafe_();
    var users = readSheetObjects_(sysDb.getSheetByName('Users'));
    var trimmedUser = String(username || '').trim();
    var matched = null;

    for (var i = 0; i < users.length; i++) {
      if (String(users[i].username) === trimmedUser) {
        matched = users[i];
        break;
      }
    }

    if (!matched || !verifyPbkdf2Password_(String(password || ''), String(matched.passwordHash || ''))) {
      writeAuditLog_(sysDb, matched ? String(matched.id) : 'anonymous', 'LOGIN_FAILED', 'Users', trimmedUser, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 'FAILED');
      return { success: false, errorCode: 'INVALID_CREDENTIALS' };
    }

    if (String(matched.status) !== 'active') {
      writeAuditLog_(sysDb, String(matched.id), 'LOGIN_BLOCKED', 'Users', String(matched.id), 'บัญชีถูกระงับการใช้งาน', 'DENIED');
      return { success: false, errorCode: 'ACCOUNT_SUSPENDED' };
    }

    var sessionId = 'sess_' + Utilities.getUuid();
    var now = new Date();
    var expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    var sessSheet = sysDb.getSheetByName('Sessions');
    batchAppendRows_(sessSheet, [buildRowByHeadersCode_(sessSheet, {
      sessionId: sessionId,
      userId: String(matched.id),
      roleKey: String(matched.roleKey),
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      isActive: true
    })]);

    var teacherProfiles = readSheetObjects_(sysDb.getSheetByName('TeacherProfiles'));
    var studentsRaw = readSheetObjects_(sysDb.getSheetByName('Students'));
    var classroomId;
    var studentId;
    for (var tp = 0; tp < teacherProfiles.length; tp++) {
      if (String(teacherProfiles[tp].userId) === String(matched.id)) {
        classroomId = String(teacherProfiles[tp].classroomId || '');
        break;
      }
    }
    for (var sr = 0; sr < studentsRaw.length; sr++) {
      if (String(studentsRaw[sr].userId) === String(matched.id)) {
        studentId = String(studentsRaw[sr].id);
        classroomId = String(studentsRaw[sr].classroomId || '');
        break;
      }
    }

    writeAuditLog_(sysDb, String(matched.id), 'LOGIN_SUCCESS', 'Sessions', sessionId, 'เข้าสู่ระบบสำเร็จ', 'SUCCESS');

    return {
      success: true,
      sessionId: sessionId,
      user: {
        id: String(matched.id),
        username: String(matched.username),
        password: '',
        fullName: String(matched.fullName),
        email: matched.email ? String(matched.email) : undefined,
        role: String(matched.roleKey),
        status: String(matched.status),
        classroomId: classroomId || undefined,
        studentId: studentId || undefined,
        avatarKey: String(matched.avatarKey || 'student_01'),
        isPrimaryAccount: matched.isPrimaryAccount === true || String(matched.isPrimaryAccount).toLowerCase() === 'true' || String(matched.id) === 'u-primary'
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function saveUserRecord(user) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = getSystemDatabaseSafe_();
    var sheet = sysDb.getSheetByName('Users');
    var rows = readSheetObjects_(sheet);
    var nowStr = new Date().toISOString();
    var found = false;
    var out = [];

    for (var i = 0; i < rows.length; i++) {
      var u = rows[i];
      if (String(u.id) === String(user.id)) {
        found = true;
        var nextHash = user.password
          ? computePbkdf2HmacSha256(user.password, generateSecureRandomHex(16), 10000)
          : String(u.passwordHash || '');
        out.push(buildRowByHeadersCode_(sheet, {
          id: user.id,
          username: user.username,
          passwordHash: nextHash,
          fullName: user.fullName,
          email: user.email !== undefined ? user.email : (u.email || ''),
          roleKey: user.role,
          status: user.status,
          avatarKey: user.avatarKey || u.avatarKey || 'student_01',
          createdAt: u.createdAt || nowStr,
          updatedAt: nowStr,
          mustSetPassword: Boolean(u.mustSetPassword),
          isPrimaryAccount: Boolean(u.isPrimaryAccount)
        }));
      } else {
        out.push(buildRowByHeadersCode_(sheet, {
          id: u.id,
          username: u.username,
          passwordHash: u.passwordHash,
          fullName: u.fullName,
          email: u.email || '',
          roleKey: u.roleKey,
          status: u.status,
          avatarKey: u.avatarKey || '',
          createdAt: u.createdAt || nowStr,
          updatedAt: u.updatedAt || nowStr,
          mustSetPassword: Boolean(u.mustSetPassword),
          isPrimaryAccount: Boolean(u.isPrimaryAccount)
        }));
      }
    }
    if (!found) {
      var newHash = computePbkdf2HmacSha256(user.password || '', generateSecureRandomHex(16), 10000);
      out.push(buildRowByHeadersCode_(sheet, {
        id: user.id,
        username: user.username,
        passwordHash: newHash,
        fullName: user.fullName,
        email: user.email || '',
        roleKey: user.role,
        status: user.status,
        avatarKey: user.avatarKey || 'student_01',
        createdAt: nowStr,
        updatedAt: nowStr,
        mustSetPassword: false,
        isPrimaryAccount: false
      }));
    }
    replaceSheetRows_(sheet, out);
    if (typeof fixUsersSheetValidations_ === 'function') {
      fixUsersSheetValidations_(sheet);
    }
    writeAuditLog_(sysDb, user.id, found ? 'UPDATE_USER' : 'CREATE_USER', 'Users', user.id, user.username, 'SUCCESS');
    bumpDataRevision_();

    if (user.role === 'teacher' && user.classroomId) {
      var tpSheet = sysDb.getSheetByName('TeacherProfiles');
      var tpRows = readSheetObjects_(tpSheet).filter(function (tp) {
        return String(tp.userId) !== String(user.id);
      });
      var tpOut = tpRows.map(function (tp) {
        return buildRowByHeadersCode_(tpSheet, {
          id: tp.id,
          userId: tp.userId,
          classroomId: tp.classroomId
        });
      });
      tpOut.push(buildRowByHeadersCode_(tpSheet, {
        id: 'tpf_' + user.id,
        userId: user.id,
        classroomId: user.classroomId
      }));
      replaceSheetRows_(tpSheet, tpOut);
    }

    if (user.role === 'student' && user.studentId) {
      var stSheet = sysDb.getSheetByName('Students');
      var stRows = readSheetObjects_(stSheet);
      var stOut = stRows.map(function (st) {
        var linkedUid = String(st.id) === String(user.studentId) ? user.id : (st.userId || '');
        return buildRowByHeadersCode_(stSheet, {
          id: st.id,
          userId: linkedUid,
          studentCode: st.studentCode,
          fullName: st.fullName,
          classroomId: st.classroomId,
          avatarKey: st.avatarKey || 'student_01'
        });
      });
      replaceSheetRows_(stSheet, stOut);
    }

    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function toggleUserStatusRecord(userId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = getSystemDatabaseSafe_();
    var sheet = sysDb.getSheetByName('Users');
    var rows = readSheetObjects_(sheet);
    var nowStr = new Date().toISOString();
    var out = rows.map(function (u) {
      // ป้องกันการระงับบัญชีหลักเริ่มต้น (u-primary)
      var isPrimary = String(u.id) === 'u-primary';
      var nextStatus = (!isPrimary && String(u.id) === String(userId))
        ? (u.status === 'active' ? 'suspended' : 'active')
        : u.status;
      return buildRowByHeadersCode_(sheet, {
        id: u.id,
        username: u.username,
        passwordHash: u.passwordHash,
        fullName: u.fullName,
        email: u.email || '',
        roleKey: u.roleKey,
        status: nextStatus,
        avatarKey: u.avatarKey || '',
        createdAt: u.createdAt || nowStr,
        updatedAt: nowStr,
        mustSetPassword: Boolean(u.mustSetPassword),
        isPrimaryAccount: Boolean(u.isPrimaryAccount)
      });
    });
    replaceSheetRows_(sheet, out);
    writeAuditLog_(sysDb, userId, 'TOGGLE_USER_STATUS', 'Users', userId, '', 'SUCCESS');
    bumpDataRevision_();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function saveClassroomRecord(classroom) {
  var sysDb = getSystemDatabaseSafe_();
  batchAppendRows_(sysDb.getSheetByName('Classrooms'), [[
    classroom.id, classroom.name, classroom.gradeLevel, classroom.advisorName
  ]]);
  syncReportingDatabase();
  bumpDataRevision_();
  return { success: true };
}

function saveStudentRecord(student) {
  var sysDb = getSystemDatabaseSafe_();
  batchAppendRows_(sysDb.getSheetByName('Students'), [[
    student.id, '', student.studentCode, student.fullName, student.classroomId, student.avatarKey || 'student_01'
  ]]);
  syncReportingDatabase();
  bumpDataRevision_();
  return { success: true };
}

function saveSystemSettings(settingsObj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = getSystemDatabaseSafe_();
    var sheet = sysDb.getSheetByName('Settings');
    var categoryMap = {
      systemOwner: 'organization',
      schoolName: 'organization',
      academicYear: 'organization',
      semester: 'organization',
      normalCheckInTime: 'attendance',
      lateThresholdMinutes: 'attendance',
      maxEvidenceSizeMb: 'evidence',
      allowedEvidenceTypes: 'evidence',
      allowRetroactiveEvidence: 'evidence',
      singleUserFullAccess: 'security'
    };
    var keys = Object.keys(settingsObj);
    var out = keys.map(function (k) {
      var val = settingsObj[k];
      var valType = Array.isArray(val) ? 'array' : typeof val;
      return [categoryMap[k] || 'system', k, JSON.stringify(val), valType];
    });
    replaceSheetRows_(sheet, out);

    // อัปเดตเมทริกซ์สิทธิ์ RBAC ให้สอดคล้องกับโหมด Single-User / Full-Access
    var rpSheet = sysDb.getSheetByName('RolePermissions');
    replaceSheetRows_(rpSheet, buildRbacMatrixRows_(rpSheet, Boolean(settingsObj.singleUserFullAccess)));
    writeAuditLog_(sysDb, 'admin', 'SETTINGS_UPDATE', 'Settings', 'system', 'singleUserFullAccess=' + Boolean(settingsObj.singleUserFullAccess), 'SUCCESS');
    bumpDataRevision_();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function createUserSession(payload) {
  var sysDb = getSystemDatabaseSafe_();
  var now = new Date();
  var expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  var sheet = sysDb.getSheetByName('Sessions');
  batchAppendRows_(sheet, [buildRowByHeadersCode_(sheet, {
    sessionId: payload.sessionId,
    userId: payload.userId,
    roleKey: payload.role,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    isActive: true
  })]);
  return { success: true, sessionId: payload.sessionId };
}

function validateUserSession(sessionId) {
  if (!sessionId) return { valid: false };
  var sysDb = getSystemDatabaseSafe_();
  var rows = readSheetObjects_(sysDb.getSheetByName('Sessions'));
  var nowIso = new Date().toISOString();
  for (var i = 0; i < rows.length; i++) {
    var s = rows[i];
    if (String(s.sessionId) === String(sessionId) && (s.isActive === true || s.isActive === 'true')) {
      if (String(s.expiresAt) > nowIso) {
        return { valid: true, userId: String(s.userId), role: String(s.roleKey) };
      }
    }
  }
  return { valid: false };
}

function invalidateUserSession(sessionId) {
  if (!sessionId) return { success: true };
  var sysDb = getSystemDatabaseSafe_();
  var sheet = sysDb.getSheetByName('Sessions');
  var rows = readSheetObjects_(sheet);
  var out = rows.map(function (s) {
    var active = String(s.sessionId) === String(sessionId) ? false : Boolean(s.isActive);
    return buildRowByHeadersCode_(sheet, {
      sessionId: s.sessionId,
      userId: s.userId,
      roleKey: s.roleKey,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      isActive: active
    });
  });
  replaceSheetRows_(sheet, out);
  return { success: true };
}

/**
 * ตรวจสอบและสร้างชีต PasswordResetRequests หากยังไม่มีในฐานข้อมูล
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} sysDb
 * @return {GoogleAppsScript.Spreadsheet.Sheet}
 */
function ensurePasswordResetRequestsSheet_(sysDb) {
  var sheet = sysDb.getSheetByName('PasswordResetRequests');
  var headers = SYSTEM_SCHEMAS.PasswordResetRequests;
  if (!sheet) {
    sheet = sysDb.insertSheet('PasswordResetRequests');
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() < 1) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * ตรวจสอบสิทธิ์ผู้ดำเนินการว่าเป็น Admin หรือบัญชีหลักที่ใช้งานอยู่หรือไม่
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} sysDb
 * @param {string} sessionId
 * @return {Object|null} ข้อมูลผู้ใช้ผู้ดำเนินการ หรือ null หากไม่มีสิทธิ์
 */
function getAuthorizedAdminActor_(sysDb, sessionId) {
  var sess = validateUserSession(sessionId);
  if (!sess.valid) return null;
  var users = readSheetObjects_(sysDb.getSheetByName('Users'));
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (String(u.id) === String(sess.userId) && String(u.status) === 'active') {
      var isPrimary = u.isPrimaryAccount === true || String(u.isPrimaryAccount).toLowerCase() === 'true' || String(u.id) === 'u-primary';
      if (String(u.roleKey) === 'admin' || isPrimary) {
        return u;
      }
    }
  }
  return null;
}

/**
 * ตรวจสอบโทเคนรีเซ็ตรหัสผ่านจากพารามิเตอร์ URL ใน doGet(e)
 * @param {string} token
 * @return {Object}
 */
function getResetPasswordContext_(token) {
  try {
    var cleanToken = String(token || '').trim();
    if (!cleanToken) return { hasToken: false, valid: false };

    var sysDb = getSystemDatabaseSafe_();
    var sheet = sysDb.getSheetByName('PasswordResetRequests');
    if (!sheet || sheet.getLastRow() < 2) {
      return { hasToken: true, valid: false, errorMessage: 'ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว' };
    }

    var rows = readSheetObjects_(sheet);
    var nowIso = new Date().toISOString();
    var matched = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (String(r.resetToken || '') === cleanToken) {
        matched = r;
        break;
      }
    }
    if (matched && String(matched.status) === 'completed') {
      return { hasToken: false, valid: false, alreadyCompleted: true };
    }
    if (!matched || String(matched.status) !== 'approved' || !matched.tokenExpiresAt || String(matched.tokenExpiresAt) <= nowIso) {
      return { hasToken: true, valid: false, errorMessage: 'ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว' };
    }

    var users = readSheetObjects_(sysDb.getSheetByName('Users'));
    var targetUser = null;
    for (var u = 0; u < users.length; u++) {
      if (String(users[u].id) === String(matched.userId) && String(users[u].status) === 'active') {
        targetUser = users[u];
        break;
      }
    }
    if (!targetUser) {
      return { hasToken: true, valid: false, errorMessage: 'ไม่พบบัญชีผู้ใช้หรือบัญชีถูกระงับการใช้งาน' };
    }

    return {
      hasToken: true,
      valid: true,
      token: cleanToken,
      userId: String(targetUser.id),
      username: String(targetUser.username),
      fullName: String(targetUser.fullName)
    };
  } catch (e) {
    return { hasToken: true, valid: false, errorMessage: 'ไม่สามารถตรวจสอบลิงก์รีเซ็ตรหัสผ่านได้' };
  }
}

/**
 * รับคำขอลืมรหัสผ่านจากหน้า Login (ไม่ส่งอีเมลทันที เพื่อประหยัดโควตาอีเมลและให้ผู้ดูแลระบบอนุมัติก่อน)
 * @param {Object} payload { identifier: string }
 * @return {Object}
 */
function requestPasswordReset(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var identifier = String((payload && payload.identifier) || '').trim().toLowerCase();
    if (!identifier) {
      return { success: false, message: 'กรุณาระบุชื่อผู้ใช้หรืออีเมล' };
    }

    var sysDb = getSystemDatabaseSafe_();
    var users = readSheetObjects_(sysDb.getSheetByName('Users'));
    var matchedUser = null;
    for (var i = 0; i < users.length; i++) {
      var u = users[i];
      var uname = String(u.username || '').trim().toLowerCase();
      var uemail = String(u.email || '').trim().toLowerCase();
      if (uname === identifier || (uemail && uemail === identifier)) {
        matchedUser = u;
        break;
      }
    }

    if (!matchedUser) {
      return { success: false, message: 'ไม่พบบัญชีผู้ใช้ที่ตรงกับชื่อผู้ใช้หรืออีเมลนี้' };
    }
    if (String(matchedUser.status) !== 'active') {
      return { success: false, message: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' };
    }

    var resetSheet = ensurePasswordResetRequestsSheet_(sysDb);
    var existingRows = readSheetObjects_(resetSheet);
    for (var j = 0; j < existingRows.length; j++) {
      if (String(existingRows[j].userId) === String(matchedUser.id) && String(existingRows[j].status) === 'pending') {
        return {
          success: true,
          alreadyPending: true,
          message: 'มีคำขอรีเซ็ตรหัสผ่านที่รอผู้ดูแลระบบอนุมัติอยู่แล้ว กรุณารอการแจ้งเตือนทางอีเมล'
        };
      }
    }

    var nowStr = new Date().toISOString();
    var reqId = 'pwr-' + Date.now() + '-' + generateSecureRandomHex(3);
    var newRow = buildRowByHeadersCode_(resetSheet, {
      id: reqId,
      userId: String(matchedUser.id),
      username: String(matchedUser.username),
      fullName: String(matchedUser.fullName),
      email: String(matchedUser.email || ''),
      roleKey: String(matchedUser.roleKey),
      status: 'pending',
      requestedAt: nowStr,
      reviewedBy: '',
      reviewedAt: '',
      reviewerNote: '',
      resetToken: '',
      tokenExpiresAt: '',
      completedAt: ''
    });
    batchAppendRows_(resetSheet, [newRow]);
    writeAuditLog_(sysDb, String(matchedUser.id), 'PASSWORD_RESET_REQUESTED', 'PasswordResetRequests', reqId, 'ผู้ใช้ส่งคำขอลืมรหัสผ่านเพื่อรอผู้ดูแลระบบอนุมัติ', 'success');
    bumpDataRevision_();

    return {
      success: true,
      requestId: reqId,
      message: 'ส่งคำขอรีเซ็ตรหัสผ่านไปยังผู้ดูแลระบบแล้ว กรุณารอการอนุมัติและตรวจสอบอีเมลของคุณ'
    };
  } catch (err) {
    return { success: false, message: 'เกิดข้อผิดพลาดในการส่งคำขอ: ' + String(err) };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ผู้ดูแลระบบหรือบัญชีหลักอนุมัติคำขอลืมรหัสผ่านและส่งอีเมลลิงก์ตั้งรหัสผ่านใหม่
 * @param {Object} payload { requestId: string, sessionId: string, appBaseUrl?: string }
 * @return {Object}
 */
function approvePasswordResetRequest(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var requestId = String((payload && payload.requestId) || '').trim();
    var sessionId = String((payload && payload.sessionId) || '').trim();
    if (!requestId || !sessionId) {
      return { success: false, message: 'ข้อมูลคำขอไม่ครบถ้วน' };
    }

    var sysDb = getSystemDatabaseSafe_();
    var actor = getAuthorizedAdminActor_(sysDb, sessionId);
    if (!actor) {
      return { success: false, message: 'เฉพาะผู้ดูแลระบบหรือบัญชีหลักเท่านั้นที่สามารถอนุมัติได้' };
    }

    var resetSheet = ensurePasswordResetRequestsSheet_(sysDb);
    var rows = readSheetObjects_(resetSheet);
    var targetReq = null;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i].id) === requestId) {
        targetReq = rows[i];
        break;
      }
    }
    if (!targetReq) {
      return { success: false, message: 'ไม่พบคำขอรีเซ็ตรหัสผ่านนี้' };
    }
    if (String(targetReq.status) !== 'pending') {
      return { success: false, message: 'คำขอนี้ถูกดำเนินการไปแล้ว' };
    }

    var users = readSheetObjects_(sysDb.getSheetByName('Users'));
    var targetUser = null;
    for (var u = 0; u < users.length; u++) {
      if (String(users[u].id) === String(targetReq.userId)) {
        targetUser = users[u];
        break;
      }
    }
    if (!targetUser || String(targetUser.status) !== 'active') {
      return { success: false, message: 'ไม่พบบัญชีผู้ใช้ที่ใช้งานอยู่' };
    }

    var targetEmail = String(targetUser.email || '').trim();
    if (!validateEmailAddress_(targetEmail)) {
      return {
        success: false,
        errorCode: 'NO_VALID_EMAIL',
        message: 'ผู้ใช้ยังไม่มีอีเมลที่ถูกต้องในระบบ กรุณาเพิ่มอีเมลให้ผู้ใช้ก่อนอนุมัติ'
      };
    }

    var rawToken = generateSecureRandomHex(24);
    var expiresHours = 24;
    var expiresAt = new Date(Date.now() + expiresHours * 60 * 60 * 1000).toISOString();
    var baseUrl = '';
    if (payload && payload.appBaseUrl) {
      baseUrl = String(payload.appBaseUrl).trim();
    }
    if (!baseUrl) {
      baseUrl = PropertiesService.getScriptProperties().getProperty('FRONTEND_URL') || '';
    }
    if (!baseUrl) {
      try {
        baseUrl = ScriptApp.getService().getUrl() || '';
      } catch (e) {
        baseUrl = '';
      }
    }
    var resetUrl = baseUrl + (baseUrl.indexOf('?') !== -1 ? '&' : '?') + 'resetToken=' + encodeURIComponent(rawToken);

    var emailRes = notifyPasswordResetApproved_(
      targetEmail,
      String(targetUser.fullName),
      String(targetUser.username),
      resetUrl,
      expiresHours
    );
    if (!emailRes || !emailRes.success) {
      return {
        success: false,
        message: (emailRes && (emailRes.message || emailRes.error)) || 'ส่งอีเมลแจ้งเตือนไม่สำเร็จ'
      };
    }

    var nowStr = new Date().toISOString();
    var out = rows.map(function (r) {
      var isTarget = String(r.id) === requestId;
      return buildRowByHeadersCode_(resetSheet, {
        id: r.id,
        userId: r.userId,
        username: r.username,
        fullName: r.fullName,
        email: isTarget ? targetEmail : (r.email || ''),
        roleKey: r.roleKey,
        status: isTarget ? 'approved' : r.status,
        requestedAt: r.requestedAt,
        reviewedBy: isTarget ? String(actor.id) : (r.reviewedBy || ''),
        reviewedAt: isTarget ? nowStr : (r.reviewedAt || ''),
        reviewerNote: isTarget ? 'อนุมัติและส่งลิงก์ทางอีเมลแล้ว' : (r.reviewerNote || ''),
        resetToken: isTarget ? rawToken : (r.resetToken || ''),
        tokenExpiresAt: isTarget ? expiresAt : (r.tokenExpiresAt || ''),
        completedAt: r.completedAt || ''
      });
    });
    replaceSheetRows_(resetSheet, out);
    writeAuditLog_(sysDb, String(actor.id), 'PASSWORD_RESET_APPROVED', 'PasswordResetRequests', requestId, 'อนุมัติคำขอลืมรหัสผ่านและส่งอีเมลไปยัง ' + targetEmail, 'success');
    bumpDataRevision_();

    return { success: true, recipient: targetEmail };
  } catch (err) {
    return { success: false, message: 'เกิดข้อผิดพลาดในการอนุมัติ: ' + String(err) };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ผู้ดูแลระบบหรือบัญชีหลักปฏิเสธคำขอลืมรหัสผ่าน
 * @param {Object} payload { requestId: string, sessionId: string, reviewerNote?: string }
 * @return {Object}
 */
function rejectPasswordResetRequest(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var requestId = String((payload && payload.requestId) || '').trim();
    var sessionId = String((payload && payload.sessionId) || '').trim();
    var reviewerNote = String((payload && payload.reviewerNote) || 'ปฏิเสธคำขอโดยผู้ดูแลระบบ').trim();
    if (!requestId || !sessionId) {
      return { success: false, message: 'ข้อมูลคำขอไม่ครบถ้วน' };
    }

    var sysDb = getSystemDatabaseSafe_();
    var actor = getAuthorizedAdminActor_(sysDb, sessionId);
    if (!actor) {
      return { success: false, message: 'เฉพาะผู้ดูแลระบบหรือบัญชีหลักเท่านั้นที่สามารถดำเนินการได้' };
    }

    var resetSheet = ensurePasswordResetRequestsSheet_(sysDb);
    var rows = readSheetObjects_(resetSheet);
    var nowStr = new Date().toISOString();
    var found = false;
    var out = rows.map(function (r) {
      var isTarget = String(r.id) === requestId && String(r.status) === 'pending';
      if (isTarget) found = true;
      return buildRowByHeadersCode_(resetSheet, {
        id: r.id,
        userId: r.userId,
        username: r.username,
        fullName: r.fullName,
        email: r.email || '',
        roleKey: r.roleKey,
        status: isTarget ? 'rejected' : r.status,
        requestedAt: r.requestedAt,
        reviewedBy: isTarget ? String(actor.id) : (r.reviewedBy || ''),
        reviewedAt: isTarget ? nowStr : (r.reviewedAt || ''),
        reviewerNote: isTarget ? reviewerNote : (r.reviewerNote || ''),
        resetToken: isTarget ? '' : (r.resetToken || ''),
        tokenExpiresAt: r.tokenExpiresAt || '',
        completedAt: r.completedAt || ''
      });
    });

    if (!found) {
      return { success: false, message: 'ไม่พบคำขอที่รออนุมัติ' };
    }

    replaceSheetRows_(resetSheet, out);
    writeAuditLog_(sysDb, String(actor.id), 'PASSWORD_RESET_REJECTED', 'PasswordResetRequests', requestId, reviewerNote, 'success');
    bumpDataRevision_();

    return { success: true };
  } catch (err) {
    return { success: false, message: 'เกิดข้อผิดพลาดในการปฏิเสธคำขอ: ' + String(err) };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ผู้ใช้ตั้งรหัสผ่านใหม่ผ่านลิงก์ resetToken ที่ได้รับทางอีเมล
 * @param {Object} payload { token: string, newPassword: string }
 * @return {Object}
 */
function completeUserPasswordReset(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var token = String((payload && payload.token) || '').trim();
    var newPassword = String((payload && payload.newPassword) || '');
    if (!token || newPassword.length < 8) {
      return { success: false, message: 'ข้อมูลไม่ถูกต้อง รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' };
    }

    var sysDb = getSystemDatabaseSafe_();
    var resetSheet = ensurePasswordResetRequestsSheet_(sysDb);
    var reqRows = readSheetObjects_(resetSheet);
    var nowStr = new Date().toISOString();
    var matchedReq = null;
    for (var i = 0; i < reqRows.length; i++) {
      if (String(reqRows[i].resetToken || '') === token && String(reqRows[i].status) === 'approved') {
        matchedReq = reqRows[i];
        break;
      }
    }
    if (!matchedReq || !matchedReq.tokenExpiresAt || String(matchedReq.tokenExpiresAt) <= nowStr) {
      return { success: false, message: 'ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว' };
    }

    var usersSheet = sysDb.getSheetByName('Users');
    var userRows = readSheetObjects_(usersSheet);
    var newHash = computePbkdf2HmacSha256(newPassword, generateSecureRandomHex(16), 10000);
    var userFound = false;
    var usersOut = userRows.map(function (u) {
      var isTarget = String(u.id) === String(matchedReq.userId) && String(u.status) === 'active';
      if (isTarget) userFound = true;
      return buildRowByHeadersCode_(usersSheet, {
        id: u.id,
        username: u.username,
        passwordHash: isTarget ? newHash : u.passwordHash,
        fullName: u.fullName,
        email: u.email || '',
        roleKey: u.roleKey,
        status: u.status,
        avatarKey: u.avatarKey || '',
        createdAt: u.createdAt || nowStr,
        updatedAt: isTarget ? nowStr : (u.updatedAt || nowStr),
        mustSetPassword: isTarget ? false : Boolean(u.mustSetPassword),
        isPrimaryAccount: Boolean(u.isPrimaryAccount)
      });
    });

    if (!userFound) {
      return { success: false, message: 'ไม่พบบัญชีผู้ใช้ที่ใช้งานอยู่' };
    }
    replaceSheetRows_(usersSheet, usersOut);

    // ยกเลิก Session เก่าทั้งหมดของผู้ใช้นี้เพื่อความปลอดภัย
    var sessSheet = sysDb.getSheetByName('Sessions');
    if (sessSheet && sessSheet.getLastRow() >= 2) {
      var sessRows = readSheetObjects_(sessSheet);
      var sessOut = sessRows.map(function (s) {
        var active = String(s.userId) === String(matchedReq.userId) ? false : Boolean(s.isActive);
        return buildRowByHeadersCode_(sessSheet, {
          sessionId: s.sessionId,
          userId: s.userId,
          roleKey: s.roleKey,
          createdAt: s.createdAt,
          expiresAt: s.expiresAt,
          isActive: active
        });
      });
      replaceSheetRows_(sessSheet, sessOut);
    }

    // อัปเดตสถานะคำขอเป็น completed และล้างโทเคน
    var reqOut = reqRows.map(function (r) {
      var isTarget = String(r.id) === String(matchedReq.id);
      return buildRowByHeadersCode_(resetSheet, {
        id: r.id,
        userId: r.userId,
        username: r.username,
        fullName: r.fullName,
        email: r.email || '',
        roleKey: r.roleKey,
        status: isTarget ? 'completed' : r.status,
        requestedAt: r.requestedAt,
        reviewedBy: r.reviewedBy || '',
        reviewedAt: r.reviewedAt || '',
        reviewerNote: r.reviewerNote || '',
        resetToken: r.resetToken || '',
        tokenExpiresAt: r.tokenExpiresAt || '',
        completedAt: isTarget ? nowStr : (r.completedAt || '')
      });
    });
    replaceSheetRows_(resetSheet, reqOut);
    writeAuditLog_(sysDb, String(matchedReq.userId), 'PASSWORD_RESET_COMPLETED', 'Users', String(matchedReq.userId), 'ผู้ใช้ตั้งรหัสผ่านใหม่ผ่านลิงก์อีเมลสำเร็จ', 'success');
    bumpDataRevision_();

    return { success: true };
  } catch (err) {
    return { success: false, message: 'เกิดข้อผิดพลาดในการตั้งรหัสผ่านใหม่: ' + String(err) };
  } finally {
    lock.releaseLock();
  }
}

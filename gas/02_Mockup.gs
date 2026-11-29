/**
 * 02_Mockup.gs
 * ระบบจัดการข้อมูลจำลองแบบทำงานอิสระและปลอดภัยต่อการรันซ้ำสำหรับระบบเช็คชื่อนักเรียน
 * ระบุและลบข้อมูลจำลองโดยใช้ ID และคีย์ที่แน่นอนจาก 03_Seeds.html เท่านั้น
 *
 * ลำดับฟังก์ชันที่กำหนด:
 * 1. createMockupData()
 * 2. clearMockupData()
 * 3. clearMockupUsers()
 * 4+. ฟังก์ชันสนับสนุนอื่นๆ
 */

// 1. createMockupData()
function createMockupData() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty(SETUP_CONSTANTS.PROP_KEYS.SETUP_COMPLETED) !== 'true') {
      runInitialSetupUnlocked_();
    } else {
      createSheets();
    }

    var sysDb = createSystemDatabase();
    var seeds = readSeedsJson_();
    var seedIds = buildSeedIdentifierSets_(seeds);

    if (hasExistingMockRows_(sysDb, seedIds)) {
      runClearMockupDataUnlocked_(sysDb, seedIds);
    }

    var nowStr = new Date().toISOString();

    if (seeds.settings) {
      var settingsCategoryMap = {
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
      var settingsSheet = sysDb.getSheetByName('Settings');
      var settingsKeys = Object.keys(seeds.settings);
      var settingsRows = [];
      for (var s = 0; s < settingsKeys.length; s++) {
        var k = settingsKeys[s];
        var val = seeds.settings[k];
        var valType = Array.isArray(val) ? 'array' : typeof val;
        settingsRows.push(buildRowFromHeaders_(settingsSheet, {
          category: settingsCategoryMap[k] || 'system',
          key: k,
          value: JSON.stringify(val),
          valueType: valType
        }));
      }
      appendRows_(settingsSheet, settingsRows);
    }

    var studentUserMap = {};
    var teacherProfileRows = [];
    if (seeds.users && seeds.users.length > 0) {
      var usersSheet = sysDb.getSheetByName('Users');
      var userRows = seeds.users.map(function (u) {
        if (u.studentId) {
          studentUserMap[u.studentId] = u.id;
        }
        if (u.role === 'teacher' && u.classroomId) {
          teacherProfileRows.push({
            id: 'tpf_' + u.id,
            userId: u.id,
            classroomId: u.classroomId
          });
        }
        var saltHex = generateSecureRandomHex(16);
        var passwordHash = computePbkdf2HmacSha256(u.password, saltHex, 10000);
        return buildRowFromHeaders_(usersSheet, {
          id: u.id,
          username: u.username,
          passwordHash: passwordHash,
          fullName: u.fullName,
          roleKey: u.role,
          status: u.status,
          avatarKey: u.avatarKey || '',
          createdAt: nowStr,
          updatedAt: nowStr,
          mustSetPassword: false,
          isPrimaryAccount: false
        });
      });
      appendRows_(usersSheet, userRows);

      var tpSheet = sysDb.getSheetByName('TeacherProfiles');
      appendRows_(tpSheet, teacherProfileRows.map(function (tp) {
        return buildRowFromHeaders_(tpSheet, tp);
      }));

      // บันทึกสิทธิ์พื้นฐานใน RolePermissions หากยังว่างอยู่
      var rpSheet = sysDb.getSheetByName('RolePermissions');
      if (rpSheet && rpSheet.getLastRow() < 2) {
        var matrix = [
          { roleKey: 'teacher', permissionKey: 'dashboard', allowed: true },
          { roleKey: 'teacher', permissionKey: 'checkIn', allowed: true },
          { roleKey: 'teacher', permissionKey: 'evidences', allowed: true },
          { roleKey: 'teacher', permissionKey: 'reports', allowed: true },
          { roleKey: 'student', permissionKey: 'overview', allowed: true },
          { roleKey: 'student', permissionKey: 'history', allowed: true },
          { roleKey: 'student', permissionKey: 'myEvidences', allowed: true },
          { roleKey: 'admin', permissionKey: 'users', allowed: true },
          { roleKey: 'admin', permissionKey: 'roster', allowed: true },
          { roleKey: 'admin', permissionKey: 'settings', allowed: true }
        ];
        appendRows_(rpSheet, matrix.map(function (m) {
          return buildRowFromHeaders_(rpSheet, m);
        }));
      }
    }

    if (seeds.classes && seeds.classes.length > 0) {
      var clsSheet = sysDb.getSheetByName('Classrooms');
      var classRows = seeds.classes.map(function (c) {
        return buildRowFromHeaders_(clsSheet, {
          id: c.id,
          name: c.name,
          gradeLevel: c.gradeLevel,
          advisorName: c.advisorName
        });
      });
      appendRows_(clsSheet, classRows);
    }

    if (seeds.students && seeds.students.length > 0) {
      var stdSheet = sysDb.getSheetByName('Students');
      var studentRows = seeds.students.map(function (st) {
        return buildRowFromHeaders_(stdSheet, {
          id: st.id,
          userId: studentUserMap[st.id] || '',
          studentCode: st.studentCode,
          fullName: st.fullName,
          classroomId: st.classroomId,
          avatarKey: st.avatarKey
        });
      });
      appendRows_(stdSheet, studentRows);
    }

    if (seeds.attendance && seeds.attendance.length > 0) {
      var attSheet = sysDb.getSheetByName('Attendance');
      var attRows = seeds.attendance.map(function (a) {
        return buildRowFromHeaders_(attSheet, {
          id: a.id,
          studentId: a.studentId,
          date: a.date,
          time: a.time,
          status: a.status,
          note: a.note || '',
          recordedBy: a.recordedBy
        });
      });
      appendRows_(attSheet, attRows);
    }

    if (seeds.evidences && seeds.evidences.length > 0) {
      var evdSheet = sysDb.getSheetByName('Evidences');
      var evdRows = seeds.evidences.map(function (e) {
        var fileId = '';
        var dataUri = seeds.images && seeds.images.evidences && e.imageKey
          ? seeds.images.evidences[e.imageKey]
          : '';
        if (dataUri) {
          var svgText = decodeURIComponent(dataUri.replace(/^data:image\/svg\+xml;utf8,/, ''));
          var blob = Utilities.newBlob(svgText, 'image/svg+xml', e.fileName || ('mock_' + e.imageKey + '.svg'));
          var stored = storeObjectInDriveStorage_(
            sysDb,
            blob,
            'evidence',
            e.id,
            e.fileName || ('mock_' + e.imageKey + '.svg'),
            '',
            { classroomId: e.classroomId, studentId: e.studentId }
          );
          fileId = stored.fileId;
        }
        return buildRowFromHeaders_(evdSheet, {
          id: e.id,
          studentId: e.studentId,
          targetDate: e.targetDate,
          type: e.type,
          reason: e.reason,
          fileId: fileId,
          imageKey: e.imageKey || '',
          status: e.status,
          submittedAt: e.submittedAt,
          reviewedBy: e.reviewedBy || '',
          reviewedAt: e.reviewedAt || '',
          reviewerNote: e.reviewerNote || ''
        });
      });
      appendRows_(evdSheet, evdRows);
    }

    props.setProperties({
      SPREADSHEET_ID: sysDb.getId(),
      SYSTEM_DATABASE_ID: sysDb.getId(),
      SETUP_COMPLETED: 'true'
    }, false);

    syncReportingDatabase();
    bumpDataRevision_();
    setupLogger('INFO', 'createMockupData completed successfully');
    return { success: true };
  } catch (err) {
    setupLogger('ERROR', 'createMockupData failed', String(err));
    return { success: false, error: String(err) };
  } finally {
    lock.releaseLock();
  }
}

// 2. clearMockupData()
function clearMockupData() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = createSystemDatabase();
    var seeds = readSeedsJson_();
    var seedIds = buildSeedIdentifierSets_(seeds);
    return runClearMockupDataUnlocked_(sysDb, seedIds);
  } finally {
    lock.releaseLock();
  }
}

// 3. clearMockupUsers()
function clearMockupUsers() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = createSystemDatabase();
    var seeds = readSeedsJson_();
    var seedIds = buildSeedIdentifierSets_(seeds);
    var usersSheet = sysDb.getSheetByName('Users');
    var userRows = readSheetObjects_(usersSheet);

    // ตรวจสอบและยืนยันตัวตนของ Mockup User จาก seedIds.userIds เท่านั้น (ไม่ลบ u-primary หรือผู้ใช้จริง)
    var verifiedMockUserIds = {};
    var mockUserCount = 0;
    for (var u = 0; u < userRows.length; u++) {
      var uid = String(userRows[u].id || '');
      if (uid !== 'u-primary' && seedIds.userIds[uid]) {
        verifiedMockUserIds[uid] = true;
        mockUserCount++;
      }
    }

    if (mockUserCount === 0) {
      return { success: true, removedUsers: 0, removedRelatedRows: 0 };
    }

    var removedRelated = 0;

    // ระบุตัวตนนักเรียนจำลองที่เชื่อมโยงผ่าน userId กับ verifiedMockUserIds เท่านั้น
    var verifiedMockStudentIds = {};
    removedRelated += deleteRowsByPredicate_(sysDb.getSheetByName('Students'), function (st) {
      var stId = String(st.id || '');
      if (seedIds.studentIds[stId] && st.userId && verifiedMockUserIds[String(st.userId)]) {
        verifiedMockStudentIds[stId] = true;
        return true;
      }
      return false;
    });

    // ลบข้อมูลโปรไฟล์ครูที่เป็นของ verifiedMockUserIds เท่านั้น
    removedRelated += deleteRowsByPredicate_(sysDb.getSheetByName('TeacherProfiles'), function (tp) {
      return tp.userId && Boolean(verifiedMockUserIds[String(tp.userId)]);
    });

    // ลบข้อมูล Session ที่เป็นของ verifiedMockUserIds เท่านั้น
    removedRelated += deleteRowsByPredicate_(sysDb.getSheetByName('Sessions'), function (sess) {
      return sess.userId && Boolean(verifiedMockUserIds[String(sess.userId)]);
    });

    // ลบข้อมูลการเช็คชื่อจำลองที่เป็นของ verifiedMockUserIds หรือ verifiedMockStudentIds เท่านั้น
    removedRelated += deleteRowsByPredicate_(sysDb.getSheetByName('Attendance'), function (att) {
      var aid = String(att.id || '');
      if (!seedIds.attendanceIds[aid]) return false;
      var byMockUser = att.recordedBy && Boolean(verifiedMockUserIds[String(att.recordedBy)]);
      var forMockStudent = att.studentId && Boolean(verifiedMockStudentIds[String(att.studentId)]);
      return byMockUser || forMockStudent;
    });

    // ลบหลักฐานการลาจำลองที่เป็นของ verifiedMockStudentIds เท่านั้น และเก็บ fileId ที่เกี่ยวข้อง
    var verifiedMockEvidenceIds = {};
    var candidateFileIds = {};
    removedRelated += deleteRowsByPredicate_(sysDb.getSheetByName('Evidences'), function (evd) {
      var eid = String(evd.id || '');
      if (seedIds.evidenceIds[eid] && evd.studentId && verifiedMockStudentIds[String(evd.studentId)]) {
        verifiedMockEvidenceIds[eid] = true;
        if (evd.fileId) {
          candidateFileIds[String(evd.fileId)] = true;
        }
        return true;
      }
      return false;
    });

    // ลบเมตาดาตาของไฟล์ที่เป็นของ verifiedMockEvidenceIds หรือ verifiedMockUserIds เท่านั้น
    var fmdSheet = sysDb.getSheetByName('FileMetadata');
    var remainingDriveFileIds = {};
    var candidateDriveFileIds = {};
    removedRelated += deleteRowsByPredicate_(fmdSheet, function (fmd) {
      var ownedByMockEvidence = fmd.entityType === 'evidence' && Boolean(verifiedMockEvidenceIds[String(fmd.entityId)]);
      var ownedByMockUser = fmd.entityType === 'avatar' && Boolean(verifiedMockUserIds[String(fmd.entityId)]);
      var matchedFileId = Boolean(candidateFileIds[String(fmd.id)]);
      if (ownedByMockEvidence || ownedByMockUser || matchedFileId) {
        if (fmd.driveFileId) {
          candidateDriveFileIds[String(fmd.driveFileId)] = true;
        }
        return true;
      }
      if (fmd.driveFileId && String(fmd.status) !== 'deleted') {
        remainingDriveFileIds[String(fmd.driveFileId)] = true;
      }
      return false;
    });

    // ย้ายไฟล์ใน Google Drive ลงถังขยะเฉพาะเมื่อไม่มี FileMetadata ที่ยังใช้งานอยู่อ้างอิงถึง
    var driveIds = Object.keys(candidateDriveFileIds);
    for (var d = 0; d < driveIds.length; d++) {
      var fid = driveIds[d];
      if (!remainingDriveFileIds[fid]) {
        try {
          DriveApp.getFileById(fid).setTrashed(true);
        } catch (e) {
          setupLogger('WARN', 'ไม่สามารถย้ายไฟล์จำลองลงถังขยะได้', String(e));
        }
      }
    }

    // ลบข้อมูลบัญชีผู้ใช้จำลองที่ยืนยันแล้วออกจากชีต Users
    var removedUsers = deleteRowsByPredicate_(usersSheet, function (usr) {
      var uid = String(usr.id || '');
      return uid !== 'u-primary' && Boolean(verifiedMockUserIds[uid]);
    });

    var rootFolder = getOrCreateRootFolder_();
    var storageFolder = getOrCreateStorageFolder_(rootFolder);
    cleanupEmptyStorageFolders_(storageFolder);

    syncReportingDatabase();
    bumpDataRevision_();
    return {
      success: true,
      removedUsers: removedUsers,
      removedRelatedRows: removedRelated
    };
  } finally {
    lock.releaseLock();
  }
}

function runClearMockupDataUnlocked_(sysDb, seedIds) {
  var totalRemoved = 0;
  var candidateDriveFileIds = {};
  var remainingDriveFileIds = {};

  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('FileMetadata'), function (fmd) {
    var ownedBySeedEvidence = fmd.entityType === 'evidence' && Boolean(seedIds.evidenceIds[String(fmd.entityId)]);
    var ownedBySeedUser = fmd.entityType === 'avatar' && Boolean(seedIds.userIds[String(fmd.entityId)]);
    if (ownedBySeedEvidence || ownedBySeedUser) {
      if (fmd.driveFileId) {
        candidateDriveFileIds[String(fmd.driveFileId)] = true;
      }
      return true;
    }
    if (fmd.driveFileId && String(fmd.status) !== 'deleted') {
      remainingDriveFileIds[String(fmd.driveFileId)] = true;
    }
    return false;
  });

  var driveIds = Object.keys(candidateDriveFileIds);
  for (var d = 0; d < driveIds.length; d++) {
    var fid = driveIds[d];
    if (!remainingDriveFileIds[fid]) {
      try {
        DriveApp.getFileById(fid).setTrashed(true);
      } catch (e) {
        setupLogger('WARN', 'ไม่สามารถย้ายไฟล์จำลองลงถังขยะได้', String(e));
      }
    }
  }

  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('Evidences'), function (row) {
    return Boolean(seedIds.evidenceIds[String(row.id)]);
  });
  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('Attendance'), function (row) {
    return Boolean(seedIds.attendanceIds[String(row.id)]);
  });
  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('Students'), function (row) {
    return Boolean(seedIds.studentIds[String(row.id)]);
  });
  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('Classrooms'), function (row) {
    return Boolean(seedIds.classroomIds[String(row.id)]);
  });
  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('TeacherProfiles'), function (row) {
    return Boolean(seedIds.teacherProfileIds[String(row.id)]) || Boolean(seedIds.userIds[String(row.userId)]);
  });
  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('Sessions'), function (row) {
    return Boolean(seedIds.userIds[String(row.userId)]);
  });
  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('Settings'), function (row) {
    return Boolean(seedIds.settingKeys[String(row.key)]);
  });
  totalRemoved += deleteRowsByPredicate_(sysDb.getSheetByName('Users'), function (row) {
    var uid = String(row.id || '');
    return uid !== 'u-primary' && Boolean(seedIds.userIds[uid]);
  });

  var rootFolder = getOrCreateRootFolder_();
  var storageFolder = getOrCreateStorageFolder_(rootFolder);
  cleanupEmptyStorageFolders_(storageFolder);

  syncReportingDatabase();
  bumpDataRevision_();
  return { success: true, removedRows: totalRemoved };
}

function buildSeedIdentifierSets_(seeds) {
  var userIds = {};
  var teacherProfileIds = {};
  var classroomIds = {};
  var studentIds = {};
  var attendanceIds = {};
  var evidenceIds = {};
  var settingKeys = {};

  (seeds.users || []).forEach(function (u) {
    userIds[String(u.id)] = true;
    if (u.role === 'teacher') {
      teacherProfileIds['tpf_' + String(u.id)] = true;
    }
  });
  (seeds.classes || []).forEach(function (c) { classroomIds[String(c.id)] = true; });
  (seeds.students || []).forEach(function (s) { studentIds[String(s.id)] = true; });
  (seeds.attendance || []).forEach(function (a) { attendanceIds[String(a.id)] = true; });
  (seeds.evidences || []).forEach(function (e) { evidenceIds[String(e.id)] = true; });
  if (seeds.settings) {
    Object.keys(seeds.settings).forEach(function (k) { settingKeys[String(k)] = true; });
  }

  return {
    userIds: userIds,
    teacherProfileIds: teacherProfileIds,
    classroomIds: classroomIds,
    studentIds: studentIds,
    attendanceIds: attendanceIds,
    evidenceIds: evidenceIds,
    settingKeys: settingKeys
  };
}

function readSeedsJson_() {
  var raw = HtmlService.createHtmlOutputFromFile('03_Seeds').getContent();
  var cleaned = raw
    .replace(/^\s*<script[^>]*>/i, '')
    .replace(/<\/script>\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

function hasExistingMockRows_(sysDb, seedIds) {
  var checks = [
    { sheetName: 'Users', set: seedIds.userIds },
    { sheetName: 'Classrooms', set: seedIds.classroomIds },
    { sheetName: 'Students', set: seedIds.studentIds },
    { sheetName: 'Attendance', set: seedIds.attendanceIds },
    { sheetName: 'Evidences', set: seedIds.evidenceIds }
  ];
  for (var i = 0; i < checks.length; i++) {
    var rows = readSheetObjects_(sysDb.getSheetByName(checks[i].sheetName));
    for (var r = 0; r < rows.length; r++) {
      if (checks[i].set[String(rows[r].id)]) {
        return true;
      }
    }
  }
  return false;
}

function appendRows_(sheet, rows) {
  if (!sheet || !rows || rows.length === 0) return;
  var startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
}

function deleteRowsByPredicate_(sheet, predicateFn) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = data[0];
  var kept = [];
  var removed = 0;

  for (var r = 1; r < data.length; r++) {
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[String(headers[c])] = data[r][c];
    }
    if (predicateFn(obj)) {
      removed++;
    } else {
      kept.push(data[r]);
    }
  }

  if (removed > 0) {
    replaceSheetRows_(sheet, kept);
  }
  return removed;
}

function buildRowFromHeaders_(sheet, recordObj) {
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

/**
 * 01_Setup.gs
 * สถาปัตยกรรมการติดตั้งและกู้คืนระบบแบบทำงานอิสระ (Standalone), ปลอดภัยต่อการรันซ้ำ (Idempotent),
 * รองรับการลองใหม่ (Retry-safe) และป้องกันการทำงานซ้อนด้วย LockService สำหรับระบบเช็คชื่อนักเรียน
 *
 * ลำดับฟังก์ชันที่กำหนด:
 * 1. initialSetup()
 * 2. restoreSetup()
 * 3. setupPasswordHashing()
 * 4. removeIsMock()
 * 5. resetUserPrimaryPassword()
 * 6+. ฟังก์ชันสนับสนุนการติดตั้ง สคีมา การซิงก์ และวงจรชีวิตของระบบ
 */

var SETUP_CONSTANTS = {
  SYSTEM_NAME: 'ระบบเช็คชื่อนักเรียน',
  SYSTEM_DATABASE_NAME: 'ระบบเช็คชื่อนักเรียน - System Database',
  REPORTING_DATABASE_NAME: 'ระบบเช็คชื่อนักเรียน - Reporting Database',
  STORAGE_FOLDER_NAME: 'Storage',
  DEFAULT_SHEET_NAME: 'Sheet1',
  SYNC_TRIGGER_HANDLER: 'syncReportingDatabase',
  MAINTENANCE_TRIGGER_HANDLER: 'validateSetupState',
  CACHE_TTL_SECONDS: 300,
  LOCK_TIMEOUT_MS: 30000,
  MAX_RETRIES: 3,
  PROP_KEYS: {
    SETUP_COMPLETED: 'SETUP_COMPLETED',
    PRE_SETUP_BACKUP: 'PRE_SETUP_BACKUP_JSON',
    ROOT_FOLDER_ID: 'ROOT_FOLDER_ID',
    STORAGE_FOLDER_ID: 'STORAGE_FOLDER_ID',
    SPREADSHEET_ID: 'SPREADSHEET_ID',
    SYSTEM_DATABASE_ID: 'SYSTEM_DATABASE_ID',
    REPORTING_DATABASE_ID: 'REPORTING_DATABASE_ID',
    SYSTEM_DATABASE_NAME: 'SYSTEM_DATABASE_NAME',
    REPORTING_DATABASE_NAME: 'REPORTING_DATABASE_NAME',
    DATABASE_SYNC_ENABLED: 'DATABASE_SYNC_ENABLED',
    DATABASE_SYNC_MODE: 'DATABASE_SYNC_MODE',
    DATABASE_SYNC_STATUS: 'DATABASE_SYNC_STATUS',
    DATABASE_LAST_SYNC_AT: 'DATABASE_LAST_SYNC_AT',
    ENVIRONMENT: 'APP_ENVIRONMENT',
    RBAC_POLICY: 'RBAC_POLICY_JSON',
    SECURITY_POLICY: 'SECURITY_POLICY_JSON',
    PERFORMANCE_CONFIG: 'PERFORMANCE_CONFIG_JSON',
    STARTUP_CONFIG: 'STARTUP_CONFIG_JSON'
  }
};

var SYSTEM_SCHEMAS = {
  Users: ['id', 'username', 'passwordHash', 'fullName', 'email', 'roleKey', 'status', 'avatarKey', 'createdAt', 'updatedAt', 'mustSetPassword', 'isPrimaryAccount'],
  TeacherProfiles: ['id', 'userId', 'classroomId'],
  Classrooms: ['id', 'name', 'gradeLevel', 'advisorName'],
  Students: ['id', 'userId', 'studentCode', 'fullName', 'classroomId', 'avatarKey'],
  Attendance: ['id', 'studentId', 'date', 'time', 'status', 'note', 'recordedBy'],
  Evidences: ['id', 'studentId', 'targetDate', 'type', 'reason', 'notifyEmail', 'fileId', 'imageKey', 'status', 'submittedAt', 'reviewedBy', 'reviewedAt', 'reviewerNote'],
  Settings: ['category', 'key', 'value', 'valueType'],
  Sessions: ['sessionId', 'userId', 'roleKey', 'createdAt', 'expiresAt', 'isActive'],
  FileMetadata: ['id', 'domain', 'entityType', 'entityId', 'storagePath', 'folderId', 'originalFileName', 'physicalFileName', 'mimeType', 'sizeBytes', 'checksum', 'yearMonth', 'driveFileId', 'thumbnailUrl', 'status', 'deletedAt', 'legacyUrl', 'uploadedAt'],
  RolePermissions: ['roleKey', 'permissionKey', 'allowed'],
  AuditLogs: ['id', 'timestamp', 'actorUserId', 'action', 'targetType', 'targetId', 'details', 'status'],
  PasswordResetRequests: ['id', 'userId', 'username', 'fullName', 'email', 'roleKey', 'status', 'requestedAt', 'reviewedBy', 'reviewedAt', 'reviewerNote', 'resetToken', 'tokenExpiresAt', 'completedAt']
};

var SHEET_ENUM_VALIDATIONS = {
  Users: {
    roleKey: ['teacher', 'student', 'admin'],
    status: ['active', 'suspended', 'inactive']
  },
  Attendance: {
    status: ['present', 'late', 'absent', 'leave']
  },
  Evidences: {
    type: ['medical', 'leaveLetter', 'activity', 'other'],
    status: ['pending', 'approved', 'rejected']
  },
  FileMetadata: {
    status: ['active', 'deleted']
  },
  PasswordResetRequests: {
    status: ['pending', 'approved', 'rejected', 'completed']
  }
};

var PLAIN_TEXT_COLUMNS = {
  id: true, userId: true, studentId: true, classroomId: true, fileId: true,
  sessionId: true, roleKey: true, permissionKey: true, actorUserId: true, targetId: true,
  username: true, passwordHash: true, studentCode: true,
  date: true, time: true, targetDate: true, submittedAt: true, createdAt: true,
  updatedAt: true, reviewedAt: true, expiresAt: true, uploadedAt: true, deletedAt: true,
  timestamp: true, checksum: true, yearMonth: true, driveFileId: true, folderId: true,
  recordedBy: true, reviewedBy: true
};

var REPORTING_SCHEMAS = {
  DailyAttendanceSummary: ['date', 'classroomId', 'classroomName', 'totalStudents', 'presentCount', 'lateCount', 'absentCount', 'leaveCount', 'attendanceRate', 'updatedAt'],
  StudentAttendanceSummary: ['studentId', 'studentCode', 'fullName', 'classroomId', 'classroomName', 'presentCount', 'lateCount', 'absentCount', 'leaveCount', 'totalDays', 'attendanceRate', 'updatedAt'],
  EvidenceAnalytics: ['classroomId', 'classroomName', 'pendingCount', 'approvedCount', 'rejectedCount', 'totalCount', 'approvalRate', 'updatedAt'],
  ExecutiveDashboard: ['metricKey', 'metricValue', 'updatedAt'],
  SyncLog: ['syncId', 'syncMode', 'status', 'recordsProcessed', 'syncedAt', 'message']
};

// 1. initialSetup()
function initialSetup() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    return runInitialSetupUnlocked_();
  } finally {
    lock.releaseLock();
  }
}

// 2. restoreSetup()
function restoreSetup() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      ScriptApp.deleteTrigger(triggers[i]);
    }

    restoreDatabase();
    restorePreSetupScriptLocation_();

    var props = PropertiesService.getScriptProperties();
    var rootFolderId = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.ROOT_FOLDER_ID);
    if (rootFolderId) {
      try {
        var rootFolder = DriveApp.getFolderById(rootFolderId);
        if (!rootFolder.isTrashed()) {
          rootFolder.setTrashed(true);
        }
      } catch (folderErr) {
        setupLogger('WARN', 'Could not trash root folder', String(folderErr));
      }
    }

    props.deleteAllProperties();
    try {
      PropertiesService.getUserProperties().deleteAllProperties();
    } catch (e) {
      setupLogger('WARN', 'Could not clear UserProperties', String(e));
    }

    CacheService.getScriptCache().removeAll(['SYSTEM_DB_ID', 'REPORTING_DB_ID']);
    setupLogger('INFO', 'restoreSetup completed successfully');
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

// 3. setupPasswordHashing()
function setupPasswordHashing() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = createSystemDatabase();
    var usersSheet = sysDb.getSheetByName('Users');
    if (!usersSheet || usersSheet.getLastRow() < 1) {
      return { success: false, message: 'ไม่พบชีต Users' };
    }

    var lastCol = usersSheet.getLastColumn();
    var headers = usersSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h);
    });

    // เปลี่ยนชื่อคอลัมน์ password เดิมเป็น passwordHash หากมีอยู่
    var passColIdx = headers.indexOf('password');
    var hashColIdx = headers.indexOf('passwordHash');
    if (hashColIdx === -1 && passColIdx !== -1) {
      usersSheet.getRange(1, passColIdx + 1).setValue('passwordHash');
      headers[passColIdx] = 'passwordHash';
      hashColIdx = passColIdx;
    }

    if (hashColIdx === -1) {
      return { success: false, message: 'ไม่พบคอลัมน์ passwordHash ในชีต Users' };
    }

    var lastRow = usersSheet.getLastRow();
    if (lastRow < 2) {
      return { success: true, migratedCount: 0 };
    }

    var hashRange = usersSheet.getRange(2, hashColIdx + 1, lastRow - 1, 1);
    var hashValues = hashRange.getValues();
    var migratedCount = 0;

    for (var r = 0; r < hashValues.length; r++) {
      var rawVal = String(hashValues[r][0] || '');
      if (!rawVal) continue;
      var parts = rawVal.split('$');
      var isAlreadyHashed = parts.length === 3 && /^\d+$/.test(parts[1]) && parts[0].length >= 16 && parts[2].length === 64;
      if (!isAlreadyHashed) {
        var saltHex = generateSecureRandomHex(16);
        hashValues[r][0] = computePbkdf2HmacSha256(rawVal, saltHex, 10000);
        migratedCount++;
      }
    }

    if (migratedCount > 0) {
      hashRange.setNumberFormat('@');
      hashRange.setValues(hashValues);
    }

    setupLogger('INFO', 'setupPasswordHashing completed', { migratedCount: migratedCount });
    return { success: true, migratedCount: migratedCount };
  } finally {
    lock.releaseLock();
  }
}

// 4. removeIsMock()
function removeIsMock() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = createSystemDatabase();
    var sheets = sysDb.getSheets();
    var removedColumns = 0;

    for (var i = 0; i < sheets.length; i++) {
      var sheet = sheets[i];
      var lastCol = sheet.getLastColumn();
      if (lastCol < 1 || sheet.getLastRow() < 1) continue;
      var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
        return String(h);
      });
      var isMockIdx = headers.indexOf('isMock');
      if (isMockIdx !== -1) {
        sheet.deleteColumn(isMockIdx + 1);
        removedColumns++;
      }
    }

    setupLogger('INFO', 'removeIsMock completed', { removedColumns: removedColumns });
    return { success: true, removedColumns: removedColumns };
  } finally {
    lock.releaseLock();
  }
}

// 5. resetUserPrimaryPassword()
function resetUserPrimaryPassword() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var sysDb = createSystemDatabase();
    var usersSheet = sysDb.getSheetByName('Users');
    if (!usersSheet || usersSheet.getLastRow() < 2) {
      return { success: false, message: 'ไม่พบบัญชีผู้ใช้ในระบบ' };
    }

    var lastRow = usersSheet.getLastRow();
    var lastCol = usersSheet.getLastColumn();
    var data = usersSheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = data[0].map(function (h) { return String(h); });

    var idIdx = headers.indexOf('id');
    var primaryIdx = headers.indexOf('isPrimaryAccount');
    var hashIdx = headers.indexOf('passwordHash');
    var mustSetIdx = headers.indexOf('mustSetPassword');
    var updatedAtIdx = headers.indexOf('updatedAt');

    if (idIdx === -1 || hashIdx === -1 || mustSetIdx === -1) {
      return { success: false, message: 'โครงสร้างคอลัมน์ Users ไม่ครบถ้วน' };
    }

    var primaryRowNumber = -1;
    var primaryUserId = 'u-primary';
    for (var r = 1; r < data.length; r++) {
      var rowId = String(data[r][idIdx] || '');
      var isPrimaryFlag = primaryIdx !== -1 && (data[r][primaryIdx] === true || data[r][primaryIdx] === 'true' || data[r][primaryIdx] === 'TRUE');
      if (rowId === 'u-primary' || isPrimaryFlag) {
        primaryRowNumber = r + 1;
        primaryUserId = rowId || 'u-primary';
        break;
      }
    }

    if (primaryRowNumber === -1) {
      return { success: false, message: 'ไม่พบบัญชีหลักในชีต Users' };
    }

    var nowStr = new Date().toISOString();
    usersSheet.getRange(primaryRowNumber, hashIdx + 1).setValue('');
    usersSheet.getRange(primaryRowNumber, mustSetIdx + 1).setValue(true);
    if (updatedAtIdx !== -1) {
      usersSheet.getRange(primaryRowNumber, updatedAtIdx + 1).setValue(nowStr);
    }

    // ยกเลิก Session เฉพาะของบัญชีหลักเท่านั้น
    var sessSheet = sysDb.getSheetByName('Sessions');
    if (sessSheet && sessSheet.getLastRow() >= 2) {
      var sLastRow = sessSheet.getLastRow();
      var sLastCol = sessSheet.getLastColumn();
      var sData = sessSheet.getRange(1, 1, sLastRow, sLastCol).getValues();
      var sHeaders = sData[0].map(function (h) { return String(h); });
      var sUserIdx = sHeaders.indexOf('userId');
      var sActiveIdx = sHeaders.indexOf('isActive');
      if (sUserIdx !== -1 && sActiveIdx !== -1) {
        var changed = false;
        for (var sr = 1; sr < sData.length; sr++) {
          if (String(sData[sr][sUserIdx]) === primaryUserId && sData[sr][sActiveIdx] !== false) {
            sData[sr][sActiveIdx] = false;
            changed = true;
          }
        }
        if (changed) {
          sessSheet.getRange(2, 1, sLastRow - 1, sLastCol).setValues(sData.slice(1));
        }
      }
    }

    // บันทึกลง AuditLogs
    var auditSheet = sysDb.getSheetByName('AuditLogs');
    if (auditSheet && auditSheet.getLastColumn() >= 1) {
      var aHeaders = auditSheet.getRange(1, 1, 1, auditSheet.getLastColumn()).getValues()[0].map(function (h) { return String(h); });
      var logObj = {
        id: 'aud_' + Utilities.getUuid(),
        timestamp: nowStr,
        actorUserId: primaryUserId,
        action: 'PRIMARY_PASSWORD_RESET',
        targetType: 'Users',
        targetId: primaryUserId,
        details: 'ล้างรหัสผ่านบัญชีหลักเพื่อตั้งรหัสผ่านใหม่',
        status: 'SUCCESS'
      };
      var logRow = aHeaders.map(function (h) { return logObj[h] !== undefined ? logObj[h] : ''; });
      auditSheet.getRange(auditSheet.getLastRow() + 1, 1, 1, logRow.length).setValues([logRow]);
    }

    PropertiesService.getScriptProperties().setProperty('DATA_REVISION', String(Date.now()));
    setupLogger('INFO', 'resetUserPrimaryPassword completed', { primaryUserId: primaryUserId });
    return { success: true, primaryUserId: primaryUserId };
  } finally {
    lock.releaseLock();
  }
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

function runInitialSetupUnlocked_() {
  try {
    setupLogger('INFO', 'Starting initialSetup');
    capturePreSetupBackup_();

    var rootFolder = getOrCreateRootFolder_();
    getOrCreateStorageFolder_(rootFolder);
    organizeScriptProjectFile_(rootFolder);

    createDatabase();
    createSheets();
    cleanupDefaultSheets();
    initializeScriptProperties();
    initializeSystemConfig();
    initializeDatabaseConfig();
    initializeDefaultData();
    initializeTriggers();
    initializeCache();

    PropertiesService.getScriptProperties().setProperty(
      SETUP_CONSTANTS.PROP_KEYS.SETUP_COMPLETED,
      'true'
    );

    var state = validateSetupState();
    setupLogger('INFO', 'initialSetup completed', state);
    return { success: state.valid, state: state };
  } catch (err) {
    setupLogger('ERROR', 'initialSetup failed', String(err));
    rollbackSetupOnFailure({ clearTriggers: false });
    return { success: false, error: String(err) };
  }
}

function capturePreSetupBackup_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(SETUP_CONSTANTS.PROP_KEYS.PRE_SETUP_BACKUP)) {
    return;
  }
  try {
    var scriptFile = DriveApp.getFileById(ScriptApp.getScriptId());
    var parentIds = [];
    var parents = scriptFile.getParents();
    while (parents.hasNext()) {
      parentIds.push(parents.next().getId());
    }
    var backup = {
      originalName: scriptFile.getName(),
      originalParentIds: parentIds,
      capturedAt: new Date().toISOString()
    };
    props.setProperty(SETUP_CONSTANTS.PROP_KEYS.PRE_SETUP_BACKUP, JSON.stringify(backup));
  } catch (e) {
    setupLogger('WARN', 'Could not capture pre-setup backup', String(e));
  }
}

function restorePreSetupScriptLocation_() {
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.PRE_SETUP_BACKUP);
  try {
    var scriptFile = DriveApp.getFileById(ScriptApp.getScriptId());
    if (raw) {
      var backup = JSON.parse(raw);
      if (backup.originalName) {
        scriptFile.setName(backup.originalName);
      }
      var restoredParent = false;
      if (backup.originalParentIds && backup.originalParentIds.length > 0) {
        for (var i = 0; i < backup.originalParentIds.length; i++) {
          try {
            var targetFolder = DriveApp.getFolderById(backup.originalParentIds[i]);
            if (!targetFolder.isTrashed()) {
              scriptFile.moveTo(targetFolder);
              restoredParent = true;
              break;
            }
          } catch (parentErr) {
            setupLogger('WARN', 'Original parent folder unavailable', String(parentErr));
          }
        }
      }
      if (!restoredParent) {
        scriptFile.moveTo(DriveApp.getRootFolder());
      }
    } else {
      scriptFile.moveTo(DriveApp.getRootFolder());
    }
  } catch (e) {
    setupLogger('WARN', 'Could not restore script project location/name', String(e));
  }
}

function setupLogger(level, message, details) {
  var payload = {
    timestamp: new Date().toISOString(),
    level: level || 'INFO',
    message: message || '',
    details: details || null
  };
  Logger.log(JSON.stringify(payload));
  return payload;
}

function executeWithRetry_(fn, label) {
  var lastErr = null;
  for (var attempt = 1; attempt <= SETUP_CONSTANTS.MAX_RETRIES; attempt++) {
    try {
      return fn();
    } catch (err) {
      lastErr = err;
      setupLogger('WARN', 'Retry attempt ' + attempt + ' failed for ' + label, String(err));
      if (attempt < SETUP_CONSTANTS.MAX_RETRIES) {
        Utilities.sleep(300 * attempt);
      }
    }
  }
  throw lastErr;
}

function getOrCreateRootFolder_() {
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.ROOT_FOLDER_ID);
  if (savedId) {
    try {
      var existing = DriveApp.getFolderById(savedId);
      if (!existing.isTrashed()) {
        if (existing.getName() !== SETUP_CONSTANTS.SYSTEM_NAME) {
          existing.setName(SETUP_CONSTANTS.SYSTEM_NAME);
        }
        return existing;
      }
    } catch (e) {
      setupLogger('WARN', 'Saved ROOT_FOLDER_ID invalid, re-detecting', String(e));
    }
  }

  var folders = DriveApp.getFoldersByName(SETUP_CONSTANTS.SYSTEM_NAME);
  while (folders.hasNext()) {
    var folder = folders.next();
    if (!folder.isTrashed()) {
      props.setProperty(SETUP_CONSTANTS.PROP_KEYS.ROOT_FOLDER_ID, folder.getId());
      return folder;
    }
  }

  var created = DriveApp.createFolder(SETUP_CONSTANTS.SYSTEM_NAME);
  props.setProperty(SETUP_CONSTANTS.PROP_KEYS.ROOT_FOLDER_ID, created.getId());
  return created;
}

function getOrCreateStorageFolder_(rootFolder) {
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.STORAGE_FOLDER_ID);
  if (savedId) {
    try {
      var existing = DriveApp.getFolderById(savedId);
      if (!existing.isTrashed()) {
        return existing;
      }
    } catch (e) {
      setupLogger('WARN', 'Saved STORAGE_FOLDER_ID invalid, re-detecting', String(e));
    }
  }

  var subs = rootFolder.getFoldersByName(SETUP_CONSTANTS.STORAGE_FOLDER_NAME);
  while (subs.hasNext()) {
    var sub = subs.next();
    if (!sub.isTrashed()) {
      props.setProperty(SETUP_CONSTANTS.PROP_KEYS.STORAGE_FOLDER_ID, sub.getId());
      return sub;
    }
  }

  var created = rootFolder.createFolder(SETUP_CONSTANTS.STORAGE_FOLDER_NAME);
  props.setProperty(SETUP_CONSTANTS.PROP_KEYS.STORAGE_FOLDER_ID, created.getId());
  return created;
}

function organizeScriptProjectFile_(rootFolder) {
  try {
    var scriptId = ScriptApp.getScriptId();
    var scriptFile = DriveApp.getFileById(scriptId);
    if (scriptFile.getName() !== SETUP_CONSTANTS.SYSTEM_NAME) {
      scriptFile.setName(SETUP_CONSTANTS.SYSTEM_NAME);
    }
    var isAlreadyInside = false;
    var parents = scriptFile.getParents();
    while (parents.hasNext()) {
      if (parents.next().getId() === rootFolder.getId()) {
        isAlreadyInside = true;
        break;
      }
    }
    if (!isAlreadyInside) {
      scriptFile.moveTo(rootFolder);
    }
  } catch (e) {
    setupLogger('WARN', 'Could not move/rename script project file', String(e));
  }
}

function findSpreadsheetInFolder_(folder, exactName) {
  var files = folder.getFilesByName(exactName);
  while (files.hasNext()) {
    var file = files.next();
    if (!file.isTrashed() && file.getMimeType() === MimeType.GOOGLE_SHEETS) {
      return SpreadsheetApp.openById(file.getId());
    }
  }
  return null;
}

function createOrGetSpreadsheet_(propKey, dbName, rootFolder) {
  var props = PropertiesService.getScriptProperties();
  var existingId = props.getProperty(propKey);
  if (existingId) {
    try {
      var file = DriveApp.getFileById(existingId);
      if (!file.isTrashed()) {
        var ss = SpreadsheetApp.openById(existingId);
        if (ss.getName() !== dbName) {
          ss.rename(dbName);
        }
        return ss;
      }
    } catch (e) {
      setupLogger('WARN', 'Spreadsheet ID invalid for ' + propKey, String(e));
    }
  }

  var detected = findSpreadsheetInFolder_(rootFolder, dbName);
  if (detected) {
    props.setProperty(propKey, detected.getId());
    return detected;
  }

  var created = SpreadsheetApp.create(dbName);
  var createdFile = DriveApp.getFileById(created.getId());
  createdFile.moveTo(rootFolder);
  props.setProperty(propKey, created.getId());
  return created;
}

function createSystemDatabase() {
  return executeWithRetry_(function () {
    var rootFolder = getOrCreateRootFolder_();
    var ss = createOrGetSpreadsheet_(
      SETUP_CONSTANTS.PROP_KEYS.SYSTEM_DATABASE_ID,
      SETUP_CONSTANTS.SYSTEM_DATABASE_NAME,
      rootFolder
    );
    PropertiesService.getScriptProperties().setProperty(
      SETUP_CONSTANTS.PROP_KEYS.SPREADSHEET_ID,
      ss.getId()
    );
    return ss;
  }, 'createSystemDatabase');
}

function createReportingDatabase() {
  return executeWithRetry_(function () {
    var rootFolder = getOrCreateRootFolder_();
    return createOrGetSpreadsheet_(
      SETUP_CONSTANTS.PROP_KEYS.REPORTING_DATABASE_ID,
      SETUP_CONSTANTS.REPORTING_DATABASE_NAME,
      rootFolder
    );
  }, 'createReportingDatabase');
}

function createDatabase() {
  var systemDb = createSystemDatabase();
  var reportingDb = createReportingDatabase();
  return {
    systemDatabaseId: systemDb.getId(),
    reportingDatabaseId: reportingDb.getId()
  };
}

function ensureSpreadsheetSchemas_(spreadsheet, schemas) {
  var sheetNames = Object.keys(schemas);
  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var headers = schemas[name];
    var sheet = spreadsheet.getSheetByName(name);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(name);
    }

    var lastCol = sheet.getLastColumn();
    var hasHeaders = false;
    if (lastCol >= headers.length && sheet.getLastRow() >= 1) {
      var existingHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
      hasHeaders = existingHeaders.join('|') === headers.join('|');
    }

    if (!hasHeaders) {
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setValues([headers]);
      headerRange.setFontWeight('bold');
      headerRange.setBackground('#EFF6FF');
      headerRange.setFontColor('#1E3A8A');
      headerRange.setVerticalAlignment('middle');
      sheet.setRowHeight(1, 32);
      sheet.setFrozenRows(1);

      // ตัดคอลัมน์ส่วนเกินและแถวว่างที่มากเกินจำเป็นออก
      var maxCols = sheet.getMaxColumns();
      if (maxCols > headers.length) {
        sheet.deleteColumns(headers.length + 1, maxCols - headers.length);
      }
      var maxRows = sheet.getMaxRows();
      if (maxRows > 50 && sheet.getLastRow() <= 50) {
        sheet.deleteRows(51, maxRows - 50);
      }

      // เปิดใช้งานตัวกรองบนแถวหัวตาราง
      if (!sheet.getFilter()) {
        headerRange.createFilter();
      }

      // กำหนดรูปแบบข้อความล้วน (@) ให้คอลัมน์รหัส คีย์หลัก คีย์นอก ชื่อผู้ใช้ และเวลา ISO 8601
      var dataRowCount = Math.max(sheet.getMaxRows() - 1, 1);
      for (var c = 0; c < headers.length; c++) {
        var colName = headers[c];
        if (PLAIN_TEXT_COLUMNS[colName]) {
          sheet.getRange(2, c + 1, dataRowCount, 1).setNumberFormat('@');
        }
      }

      // กำหนดกฎการตรวจสอบความถูกต้องของข้อมูล (Data Validation) สำหรับคอลัมน์สถานะและค่าที่กำหนดไว้
      var validations = SHEET_ENUM_VALIDATIONS[name];
      if (validations) {
        var valCols = Object.keys(validations);
        for (var v = 0; v < valCols.length; v++) {
          var vColName = valCols[v];
          var colIdx = headers.indexOf(vColName);
          if (colIdx !== -1) {
            var rule = SpreadsheetApp.newDataValidation()
              .requireValueInList(validations[vColName], true)
              .setAllowInvalid(false)
              .build();
            sheet.getRange(2, colIdx + 1, dataRowCount, 1).setDataValidation(rule);
          }
        }
      }
    }
  }
}

function createSheets() {
  var sysDb = createSystemDatabase();
  var repDb = createReportingDatabase();
  ensureSpreadsheetSchemas_(sysDb, SYSTEM_SCHEMAS);
  ensureSpreadsheetSchemas_(repDb, REPORTING_SCHEMAS);
  return true;
}

function createSheetSchemas() {
  return createSheets();
}

function cleanupDefaultSheets() {
  var sysDb = createSystemDatabase();
  var repDb = createReportingDatabase();
  var dbs = [sysDb, repDb];
  for (var i = 0; i < dbs.length; i++) {
    var ss = dbs[i];
    var defaultSheet = ss.getSheetByName(SETUP_CONSTANTS.DEFAULT_SHEET_NAME);
    if (defaultSheet && ss.getSheets().length > 1) {
      ss.deleteSheet(defaultSheet);
    }
  }
  return true;
}

function initializeScriptProperties() {
  var props = PropertiesService.getScriptProperties();
  var sysDb = createSystemDatabase();
  var repDb = createReportingDatabase();
  var rootFolder = getOrCreateRootFolder_();
  var storageFolder = getOrCreateStorageFolder_(rootFolder);

  props.setProperties({
    ROOT_FOLDER_ID: rootFolder.getId(),
    STORAGE_FOLDER_ID: storageFolder.getId(),
    SPREADSHEET_ID: sysDb.getId(),
    SYSTEM_DATABASE_ID: sysDb.getId(),
    REPORTING_DATABASE_ID: repDb.getId(),
    SYSTEM_DATABASE_NAME: SETUP_CONSTANTS.SYSTEM_DATABASE_NAME,
    REPORTING_DATABASE_NAME: SETUP_CONSTANTS.REPORTING_DATABASE_NAME,
    APP_ENVIRONMENT: 'production'
  }, false);

  try {
    PropertiesService.getUserProperties().setProperty('LAST_INITIALIZED_AT', new Date().toISOString());
  } catch (e) {
    setupLogger('WARN', 'UserProperties skipped', String(e));
  }
  return true;
}

function initializeDatabaseConfig() {
  var props = PropertiesService.getScriptProperties();
  props.setProperties({
    DATABASE_SYNC_ENABLED: 'true',
    DATABASE_SYNC_MODE: 'incremental',
    DATABASE_SYNC_STATUS: 'READY',
    DATABASE_LAST_SYNC_AT: ''
  }, false);
  return true;
}

function initializeDatabaseSync() {
  initializeDatabaseConfig();
  return syncReportingDatabase();
}

function initializeSystemConfig() {
  var props = PropertiesService.getScriptProperties();
  var securityPolicy = {
    sessionTtlHours: 24,
    allowPlainSeedAuth: true,
    requireActiveStatus: true
  };
  var rbacPolicy = {
    teacher: ['dashboard', 'checkIn', 'evidences', 'reports'],
    student: ['overview', 'history', 'myEvidences'],
    admin: ['users', 'roster', 'settings']
  };
  var performanceConfig = {
    cacheTtlSeconds: SETUP_CONSTANTS.CACHE_TTL_SECONDS,
    batchSize: 100
  };
  var startupConfig = {
    systemName: SETUP_CONSTANTS.SYSTEM_NAME,
    initializedAt: new Date().toISOString()
  };

  props.setProperties({
    SECURITY_POLICY_JSON: JSON.stringify(securityPolicy),
    RBAC_POLICY_JSON: JSON.stringify(rbacPolicy),
    PERFORMANCE_CONFIG_JSON: JSON.stringify(performanceConfig),
    STARTUP_CONFIG_JSON: JSON.stringify(startupConfig)
  }, false);
  return true;
}

function initializeDefaultData() {
  // คงความว่างเปล่าของทุกชีต (มีเฉพาะแถวหัวตาราง) เมื่อรัน initialSetup()
  return true;
}

function initializeTriggers() {
  var existing = ScriptApp.getProjectTriggers();
  var hasSync = false;
  var hasMaint = false;

  for (var i = 0; i < existing.length; i++) {
    var handler = existing[i].getHandlerFunction();
    if (handler === SETUP_CONSTANTS.SYNC_TRIGGER_HANDLER) {
      if (hasSync) {
        ScriptApp.deleteTrigger(existing[i]);
      } else {
        hasSync = true;
      }
    } else if (handler === SETUP_CONSTANTS.MAINTENANCE_TRIGGER_HANDLER) {
      if (hasMaint) {
        ScriptApp.deleteTrigger(existing[i]);
      } else {
        hasMaint = true;
      }
    }
  }

  if (!hasSync) {
    ScriptApp.newTrigger(SETUP_CONSTANTS.SYNC_TRIGGER_HANDLER)
      .timeBased()
      .everyHours(1)
      .create();
  }
  if (!hasMaint) {
    ScriptApp.newTrigger(SETUP_CONSTANTS.MAINTENANCE_TRIGGER_HANDLER)
      .timeBased()
      .everyDays(1)
      .atHour(2)
      .create();
  }
  return true;
}

function initializeCache() {
  var cache = CacheService.getScriptCache();
  var props = PropertiesService.getScriptProperties().getProperties();
  cache.put('SYSTEM_DB_ID', props.SYSTEM_DATABASE_ID || '', SETUP_CONSTANTS.CACHE_TTL_SECONDS);
  cache.put('REPORTING_DB_ID', props.REPORTING_DATABASE_ID || '', SETUP_CONSTANTS.CACHE_TTL_SECONDS);
  return true;
}

function validateDatabaseState() {
  var props = PropertiesService.getScriptProperties();
  var sysId = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.SYSTEM_DATABASE_ID);
  var repId = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.REPORTING_DATABASE_ID);
  if (!sysId || !repId) {
    return { valid: false, reason: 'Missing database IDs' };
  }

  var sysDb = SpreadsheetApp.openById(sysId);
  var repDb = SpreadsheetApp.openById(repId);

  var sysSheets = Object.keys(SYSTEM_SCHEMAS);
  for (var i = 0; i < sysSheets.length; i++) {
    if (!sysDb.getSheetByName(sysSheets[i])) {
      return { valid: false, reason: 'Missing system sheet: ' + sysSheets[i] };
    }
  }

  var repSheets = Object.keys(REPORTING_SCHEMAS);
  for (var j = 0; j < repSheets.length; j++) {
    if (!repDb.getSheetByName(repSheets[j])) {
      return { valid: false, reason: 'Missing reporting sheet: ' + repSheets[j] };
    }
  }

  return { valid: true, systemDatabaseId: sysId, reportingDatabaseId: repId };
}

function validateSetupState() {
  var dbCheck = validateDatabaseState();
  var props = PropertiesService.getScriptProperties();
  return {
    valid: dbCheck.valid && props.getProperty(SETUP_CONSTANTS.PROP_KEYS.SETUP_COMPLETED) === 'true',
    database: dbCheck
  };
}

function syncReportingDatabase() {
  var props = PropertiesService.getScriptProperties();
  var sysId = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.SYSTEM_DATABASE_ID);
  var repId = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.REPORTING_DATABASE_ID);
  if (!sysId || !repId) {
    return { success: false, message: 'Databases not initialized' };
  }

  try {
    var sysDb = SpreadsheetApp.openById(sysId);
    var repDb = SpreadsheetApp.openById(repId);
    ensureSpreadsheetSchemas_(repDb, REPORTING_SCHEMAS);

    var classrooms = readSheetObjects_(sysDb.getSheetByName('Classrooms'));
    var students = readSheetObjects_(sysDb.getSheetByName('Students'));
    var attendance = readSheetObjects_(sysDb.getSheetByName('Attendance'));
    var evidences = readSheetObjects_(sysDb.getSheetByName('Evidences'));
    var nowStr = new Date().toISOString();

    var classroomMap = {};
    for (var c = 0; c < classrooms.length; c++) {
      classroomMap[classrooms[c].id] = classrooms[c].name;
    }

    var studentClassMap = {};
    for (var sm = 0; sm < students.length; sm++) {
      studentClassMap[String(students[sm].id)] = String(students[sm].classroomId || '');
    }

    var dailyBuckets = {};
    for (var a = 0; a < attendance.length; a++) {
      var rec = attendance[a];
      var derivedClassId = studentClassMap[String(rec.studentId)] || '';
      var key = rec.date + '|' + derivedClassId;
      if (!dailyBuckets[key]) {
        dailyBuckets[key] = {
          date: rec.date,
          classroomId: derivedClassId,
          classroomName: classroomMap[derivedClassId] || '',
          present: 0,
          late: 0,
          absent: 0,
          leave: 0
        };
      }
      if (rec.status === 'present') dailyBuckets[key].present++;
      else if (rec.status === 'late') dailyBuckets[key].late++;
      else if (rec.status === 'absent') dailyBuckets[key].absent++;
      else if (rec.status === 'leave') dailyBuckets[key].leave++;
    }

    var dailyRows = [];
    var dailyKeys = Object.keys(dailyBuckets);
    for (var dk = 0; dk < dailyKeys.length; dk++) {
      var b = dailyBuckets[dailyKeys[dk]];
      var totalInClass = students.filter(function (s) { return s.classroomId === b.classroomId; }).length;
      var rate = totalInClass > 0 ? Math.round(((b.present + b.late) / totalInClass) * 1000) / 10 : 0;
      dailyRows.push([
        b.date, b.classroomId, b.classroomName, totalInClass,
        b.present, b.late, b.absent, b.leave, rate, nowStr
      ]);
    }
    replaceSheetRows_(repDb.getSheetByName('DailyAttendanceSummary'), dailyRows);

    var studentRows = [];
    for (var si = 0; si < students.length; si++) {
      var std = students[si];
      var sAtt = attendance.filter(function (r) { return r.studentId === std.id; });
      var p = 0, l = 0, ab = 0, lv = 0;
      for (var k = 0; k < sAtt.length; k++) {
        if (sAtt[k].status === 'present') p++;
        else if (sAtt[k].status === 'late') l++;
        else if (sAtt[k].status === 'absent') ab++;
        else if (sAtt[k].status === 'leave') lv++;
      }
      var tot = sAtt.length;
      var sRate = tot > 0 ? Math.round(((p + l) / tot) * 1000) / 10 : 0;
      studentRows.push([
        std.id, std.studentCode, std.fullName, std.classroomId,
        classroomMap[std.classroomId] || '', p, l, ab, lv, tot, sRate, nowStr
      ]);
    }
    replaceSheetRows_(repDb.getSheetByName('StudentAttendanceSummary'), studentRows);

    var evdRows = [];
    var totalPendingEvd = 0;
    var totalApprovedEvd = 0;
    var totalRejectedEvd = 0;
    for (var ci = 0; ci < classrooms.length; ci++) {
      var cls = classrooms[ci];
      var cEvd = evidences.filter(function (e) {
        return studentClassMap[String(e.studentId)] === cls.id;
      });
      var pend = 0, appr = 0, rej = 0;
      for (var ei = 0; ei < cEvd.length; ei++) {
        if (cEvd[ei].status === 'pending') pend++;
        else if (cEvd[ei].status === 'approved') appr++;
        else if (cEvd[ei].status === 'rejected') rej++;
      }
      totalPendingEvd += pend;
      totalApprovedEvd += appr;
      totalRejectedEvd += rej;
      var approvalRate = cEvd.length > 0 ? Math.round((appr / cEvd.length) * 1000) / 10 : 0;
      evdRows.push([cls.id, cls.name, pend, appr, rej, cEvd.length, approvalRate, nowStr]);
    }
    replaceSheetRows_(repDb.getSheetByName('EvidenceAnalytics'), evdRows);

    var totalAtt = attendance.length;
    var totalPresentOrLate = attendance.filter(function (r) {
      return r.status === 'present' || r.status === 'late';
    }).length;
    var overallRate = totalAtt > 0 ? Math.round((totalPresentOrLate / totalAtt) * 1000) / 10 : 0;

    var execRows = [
      ['totalStudents', students.length, nowStr],
      ['totalClassrooms', classrooms.length, nowStr],
      ['totalAttendanceRecords', totalAtt, nowStr],
      ['overallAttendanceRate', overallRate, nowStr],
      ['totalEvidences', evidences.length, nowStr],
      ['pendingEvidences', totalPendingEvd, nowStr],
      ['approvedEvidences', totalApprovedEvd, nowStr],
      ['rejectedEvidences', totalRejectedEvd, nowStr]
    ];
    replaceSheetRows_(repDb.getSheetByName('ExecutiveDashboard'), execRows);

    var processed = dailyRows.length + studentRows.length + evdRows.length + execRows.length;
    var logSheet = repDb.getSheetByName('SyncLog');
    if (logSheet) {
      var logStart = logSheet.getLastRow() + 1;
      logSheet.getRange(logStart, 1, 1, 6).setValues([
        ['sync_' + Date.now(), 'incremental', 'SUCCESS', processed, nowStr, 'OK']
      ]);
    }

    CacheService.getScriptCache().remove('REPORTING_SNAPSHOT_V1');

    props.setProperties({
      DATABASE_SYNC_STATUS: 'SYNCED',
      DATABASE_LAST_SYNC_AT: nowStr
    });
    return { success: true, recordsProcessed: processed, syncedAt: nowStr };
  } catch (err) {
    props.setProperty(SETUP_CONSTANTS.PROP_KEYS.DATABASE_SYNC_STATUS, 'ERROR');
    setupLogger('ERROR', 'syncReportingDatabase failed', String(err));
    return { success: false, message: String(err) };
  }
}

function readSheetObjects_(sheet) {
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  var data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = data[0];
  var rows = [];
  for (var r = 1; r < data.length; r++) {
    var obj = {};
    var empty = true;
    for (var c = 0; c < headers.length; c++) {
      var val = data[r][c];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      if (val !== '' && val !== null && val !== undefined) {
        empty = false;
      }
      obj[String(headers[c])] = val;
    }
    if (!empty) {
      rows.push(obj);
    }
  }
  return rows;
}

function replaceSheetRows_(sheet, rows) {
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow > 1 && lastCol > 0) {
    sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
  }
  if (rows && rows.length > 0) {
    sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
}

function rollbackSetupOnFailure(createdResources) {
  setupLogger('WARN', 'Executing rollbackSetupOnFailure', createdResources);
  try {
    if (createdResources && createdResources.clearTriggers) {
      var triggers = ScriptApp.getProjectTriggers();
      for (var i = 0; i < triggers.length; i++) {
        ScriptApp.deleteTrigger(triggers[i]);
      }
    }
  } catch (e) {
    setupLogger('ERROR', 'Rollback failed', String(e));
  }
}

function restoreDatabase() {
  var props = PropertiesService.getScriptProperties();
  var ids = [
    props.getProperty(SETUP_CONSTANTS.PROP_KEYS.SYSTEM_DATABASE_ID),
    props.getProperty(SETUP_CONSTANTS.PROP_KEYS.REPORTING_DATABASE_ID)
  ];
  for (var i = 0; i < ids.length; i++) {
    if (ids[i]) {
      try {
        DriveApp.getFileById(ids[i]).setTrashed(true);
      } catch (e) {
        setupLogger('WARN', 'Could not trash database ' + ids[i], String(e));
      }
    }
  }
  return true;
}

/**
 * แก้ไข Data Validation ของชีต Users ให้คอลัมน์ email เป็นการตรวจสอบอีเมล
 * และจัดคอลัมน์ roleKey / status ให้ตรงตำแหน่งที่ถูกต้อง
 * @param {GoogleAppsScript.Spreadsheet.Sheet} usersSheet
 */
function fixUsersSheetValidations_(usersSheet) {
  if (!usersSheet || usersSheet.getLastColumn() < 1) return;
  var lastCol = usersSheet.getLastColumn();
  var headers = usersSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h).trim();
  });
  var maxRows = Math.max(usersSheet.getMaxRows() - 1, 1);

  var emailIdx = headers.indexOf('email');
  if (emailIdx !== -1) {
    var emailRange = usersSheet.getRange(2, emailIdx + 1, maxRows, 1);
    emailRange.clearDataValidations();
    var emailRule = SpreadsheetApp.newDataValidation()
      .requireTextIsEmail()
      .setAllowInvalid(false)
      .setHelpText('กรุณากรอกรูปแบบอีเมลที่ถูกต้อง เช่น user@example.com')
      .build();
    emailRange.setDataValidation(emailRule);
  }

  var roleIdx = headers.indexOf('roleKey');
  if (roleIdx !== -1) {
    var roleRange = usersSheet.getRange(2, roleIdx + 1, maxRows, 1);
    roleRange.clearDataValidations();
    var roleRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(SHEET_ENUM_VALIDATIONS.Users.roleKey, true)
      .setAllowInvalid(false)
      .build();
    roleRange.setDataValidation(roleRule);
  }

  var statusIdx = headers.indexOf('status');
  if (statusIdx !== -1) {
    var statusRange = usersSheet.getRange(2, statusIdx + 1, maxRows, 1);
    statusRange.clearDataValidations();
    var statusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(SHEET_ENUM_VALIDATIONS.Users.status, true)
      .setAllowInvalid(false)
      .build();
    statusRange.setDataValidation(statusRule);
  }
}

/**
 * ฟังก์ชันสำหรับรันจาก Apps Script Editor เพื่อล้าง dropdown เก่าในคอลัมน์ email
 * และตั้งค่า Data Validation สำหรับ Email / roleKey / status ในชีต Users ให้ถูกต้อง
 */
function fixUsersEmailColumn() {
  var lock = LockService.getScriptLock();
  lock.waitLock(SETUP_CONSTANTS.LOCK_TIMEOUT_MS);
  try {
    var props = PropertiesService.getScriptProperties();
    var sysId = props.getProperty(SETUP_CONSTANTS.PROP_KEYS.SYSTEM_DATABASE_ID);
    var sysDb = sysId ? SpreadsheetApp.openById(sysId) : SpreadsheetApp.getActiveSpreadsheet();
    if (!sysDb) return { success: false, message: 'ไม่พบฐานข้อมูล System Database' };
    var usersSheet = sysDb.getSheetByName('Users');
    if (!usersSheet) return { success: false, message: 'ไม่พบชีต Users' };
    fixUsersSheetValidations_(usersSheet);
    SpreadsheetApp.flush();
    Logger.log('fixUsersEmailColumn: ปรับแก้ Data Validation ของคอลัมน์ email, roleKey และ status ในชีต Users เรียบร้อยแล้ว');
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

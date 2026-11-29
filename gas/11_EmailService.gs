/**
 * 11_EmailService.gs
 * บริการแจ้งเตือนทางอีเมลด้วย Google Apps Script MailApp.sendEmail()
 * รวมการตั้งค่า การตรวจสอบอีเมล การตรวจสอบโควตารายวัน การจัดการข้อผิดพลาด และ testSendEmail()
 */

var EMAIL_CONFIG = {
  SENDER_NAME: 'ระบบเช็คชื่อนักเรียน',
  MIN_QUOTA_RESERVE: 5,
  EMAIL_REGEX: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
};

function validateEmailAddress_(email) {
  var trimmed = String(email || '').trim();
  if (!trimmed) return false;
  return EMAIL_CONFIG.EMAIL_REGEX.test(trimmed);
}

function getEmailQuotaRemaining() {
  try {
    return MailApp.getRemainingDailyQuota();
  } catch (err) {
    setupLogger('WARN', 'ไม่สามารถตรวจสอบโควตาการส่งอีเมลได้', String(err));
    return 0;
  }
}

function sendEmailNotification_(to, subject, bodyText, htmlBody) {
  try {
    var recipient = String(to || '').trim();
    if (!validateEmailAddress_(recipient)) {
      return { success: false, reason: 'INVALID_RECIPIENT' };
    }

    var remaining = getEmailQuotaRemaining();
    if (remaining <= EMAIL_CONFIG.MIN_QUOTA_RESERVE) {
      setupLogger('WARN', 'โควตาการส่งอีเมลรายวันเหลือน้อยเกินไป', { remaining: remaining });
      return { success: false, reason: 'QUOTA_LOW', remaining: remaining };
    }

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      body: bodyText,
      htmlBody: htmlBody || undefined,
      name: EMAIL_CONFIG.SENDER_NAME
    });

    var okResult = { success: true, recipient: recipient, remaining: remaining - 1 };
    Logger.log('ส่งอีเมลสำเร็จ: ' + JSON.stringify(okResult));
    return okResult;
  } catch (err) {
    setupLogger('ERROR', 'ส่งอีเมลแจ้งเตือนไม่สำเร็จ', String(err));
    return { success: false, error: String(err) };
  }
}

/**
 * ค้นหาอีเมลสำรองจากชีต Users (เน้นบัญชีหลักก่อน หากไม่มีจึงใช้อีเมลแรกที่ถูกต้อง)
 * @return {string}
 */
function getFallbackUserEmailFromSheet_() {
  try {
    var ss = typeof getSystemSpreadsheet_ === 'function'
      ? getSystemSpreadsheet_()
      : SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return '';
    var sheet = ss.getSheetByName('Users');
    if (!sheet || sheet.getLastRow() < 2) return '';
    var values = sheet.getDataRange().getValues();
    var headers = values[0];
    var emailCol = headers.indexOf('email');
    var idCol = headers.indexOf('id');
    var primaryCol = headers.indexOf('isPrimaryAccount');
    if (emailCol === -1) return '';

    var firstValid = '';
    for (var i = 1; i < values.length; i++) {
      var candidate = String(values[i][emailCol] || '').trim();
      if (!validateEmailAddress_(candidate)) continue;
      var isPrimary = (idCol !== -1 && String(values[i][idCol] || '') === 'u-primary') ||
        (primaryCol !== -1 && (values[i][primaryCol] === true || String(values[i][primaryCol]).toLowerCase() === 'true'));
      if (isPrimary) return candidate;
      if (!firstValid) firstValid = candidate;
    }
    return firstValid;
  } catch (e) {
    return '';
  }
}

/**
 * ฟังก์ชันทดสอบการส่งอีเมลจาก Apps Script Editor
 * @param {string=} recipientEmail อีเมลปลายทาง (ถ้าไม่ระบุจะใช้บัญชีผู้รันหรืออีเมลในชีต Users)
 * @return {Object} ผลการทดสอบ
 */
function testSendEmail(recipientEmail) {
  try {
    var fallbackEmail = '';
    try {
      fallbackEmail = Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail() || '';
    } catch (e) {
      fallbackEmail = '';
    }
    if (!validateEmailAddress_(fallbackEmail)) {
      fallbackEmail = getFallbackUserEmailFromSheet_();
    }
    var target = String(recipientEmail || fallbackEmail).trim();
    if (!validateEmailAddress_(target)) {
      var invalidResult = { success: false, message: 'ไม่พบอีเมลปลายทางหรือรูปแบบไม่ถูกต้อง', target: target };
      Logger.log('testSendEmail: ' + JSON.stringify(invalidResult));
      return invalidResult;
    }
    var subject = '[' + EMAIL_CONFIG.SENDER_NAME + '] ทดสอบการส่งอีเมลแจ้งเตือน';
    var body = 'ข้อความนี้เป็นการทดสอบการทำงานของระบบแจ้งเตือนทางอีเมล (' + new Date().toISOString() + ')';
    var res = sendEmailNotification_(target, subject, body);
    Logger.log('testSendEmail result: ' + JSON.stringify(res));
    return res;
  } catch (err) {
    Logger.log('testSendEmail error: ' + String(err));
    return { success: false, error: String(err) };
  }
}

function notifyEvidenceSubmitted_(sysDb, record) {
  try {
    var users = readSheetObjects_(sysDb.getSheetByName('Users'));
    var teacherProfiles = readSheetObjects_(sysDb.getSheetByName('TeacherProfiles'));
    var students = readSheetObjects_(sysDb.getSheetByName('Students'));

    var student = null;
    for (var s = 0; s < students.length; s++) {
      if (String(students[s].id) === String(record.studentId)) {
        student = students[s];
        break;
      }
    }

    var classroomId = student ? String(student.classroomId) : String(record.classroomId || '');
    var teacherUserIds = {};
    for (var tp = 0; tp < teacherProfiles.length; tp++) {
      if (String(teacherProfiles[tp].classroomId) === classroomId) {
        teacherUserIds[String(teacherProfiles[tp].userId)] = true;
      }
    }

    var recipients = [];
    for (var u = 0; u < users.length; u++) {
      if (teacherUserIds[String(users[u].id)] && validateEmailAddress_(users[u].email)) {
        recipients.push(String(users[u].email).trim());
      }
    }

    if (recipients.length === 0) return { success: true, skipped: true };

    var studentName = student ? String(student.fullName) : String(record.studentId);
    var subject = '[' + EMAIL_CONFIG.SENDER_NAME + '] มีการยื่นหลักฐานการเข้าเรียนใหม่: ' + studentName;
    var body =
      'นักเรียน: ' + studentName + '\n' +
      'วันที่อ้างอิง: ' + record.targetDate + '\n' +
      'เหตุผล: ' + record.reason + '\n' +
      'ไฟล์แนบ: ' + record.fileName;

    var sent = 0;
    for (var r = 0; r < recipients.length; r++) {
      var res = sendEmailNotification_(recipients[r], subject, body);
      if (res.success) sent++;
    }
    return { success: true, sent: sent };
  } catch (err) {
    setupLogger('WARN', 'แจ้งเตือนครูเมื่อยื่นหลักฐานไม่สำเร็จ', String(err));
    return { success: false, error: String(err) };
  }
}

function notifyEvidenceReviewed_(sysDb, evidenceRow) {
  try {
    var users = readSheetObjects_(sysDb.getSheetByName('Users'));
    var students = readSheetObjects_(sysDb.getSheetByName('Students'));

    var student = null;
    for (var s = 0; s < students.length; s++) {
      if (String(students[s].id) === String(evidenceRow.studentId)) {
        student = students[s];
        break;
      }
    }

    var targetEmail = String(evidenceRow.notifyEmail || '').trim();
    if (!validateEmailAddress_(targetEmail) && student && student.userId) {
      for (var u = 0; u < users.length; u++) {
        if (String(users[u].id) === String(student.userId) && validateEmailAddress_(users[u].email)) {
          targetEmail = String(users[u].email).trim();
          break;
        }
      }
    }

    if (!validateEmailAddress_(targetEmail)) {
      return { success: true, skipped: true };
    }

    var statusLabel = String(evidenceRow.status) === 'approved' ? 'อนุมัติแล้ว' : 'ไม่อนุมัติ';
    var subject = '[' + EMAIL_CONFIG.SENDER_NAME + '] ผลการพิจารณาหลักฐาน (' + evidenceRow.targetDate + '): ' + statusLabel;
    var body =
      'ผลการพิจารณา: ' + statusLabel + '\n' +
      'วันที่อ้างอิง: ' + evidenceRow.targetDate + '\n' +
      'ความเห็นผู้ตรวจ: ' + (evidenceRow.reviewerNote || '-');

    return sendEmailNotification_(targetEmail, subject, body);
  } catch (err) {
    setupLogger('WARN', 'แจ้งเตือนนักเรียนเมื่อตรวจหลักฐานไม่สำเร็จ', String(err));
    return { success: false, error: String(err) };
  }
}

/**
 * ส่งอีเมลแจ้งลิงก์สำหรับตั้งรหัสผ่านใหม่เมื่อผู้ดูแลระบบอนุมัติคำขอลืมรหัสผ่าน
 * @param {string} recipientEmail อีเมลปลายทางของผู้ใช้
 * @param {string} fullName ชื่อ-สกุลของผู้ใช้
 * @param {string} username ชื่อผู้ใช้
 * @param {string} resetUrl ลิงก์สำหรับตั้งรหัสผ่านใหม่
 * @param {number} expiresHours จำนวนชั่วโมงก่อนลิงก์หมดอายุ
 * @return {Object} ผลการส่งอีเมล
 */
function notifyPasswordResetApproved_(recipientEmail, fullName, username, resetUrl, expiresHours) {
  try {
    var targetEmail = String(recipientEmail || '').trim();
    if (!validateEmailAddress_(targetEmail)) {
      return { success: false, message: 'รูปแบบอีเมลผู้ใช้ไม่ถูกต้อง' };
    }
    var hours = expiresHours || 24;
    var subject = '[' + EMAIL_CONFIG.SENDER_NAME + '] คำขอตั้งรหัสผ่านใหม่ได้รับการอนุมัติแล้ว';
    var body =
      'เรียนคุณ ' + (fullName || username) + ',\n\n' +
      'คำขอรีเซ็ตรหัสผ่านสำหรับบัญชีผู้ใช้ "' + username + '" ได้รับการอนุมัติจากผู้ดูแลระบบแล้ว\n' +
      'กรุณาคลิกลิงก์ด้านล่างเพื่อตั้งรหัสผ่านใหม่ (ลิงก์มีอายุ ' + hours + ' ชั่วโมง):\n\n' +
      resetUrl + '\n\n' +
      'หากคุณไม่ได้เป็นผู้ส่งคำขอนี้ กรุณาติดต่อผู้ดูแลระบบทันที';

    return sendEmailNotification_(targetEmail, subject, body);
  } catch (err) {
    setupLogger('WARN', 'ส่งอีเมลรีเซ็ตรหัสผ่านไม่สำเร็จ', String(err));
    return { success: false, error: String(err), message: 'ส่งอีเมลไม่สำเร็จ: ' + String(err) };
  }
}

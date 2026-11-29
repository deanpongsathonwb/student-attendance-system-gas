export type UserRole = 'teacher' | 'student' | 'admin';

export type UserStatus = 'active' | 'suspended';

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'leave';

export type EvidenceStatus = 'pending' | 'approved' | 'rejected';

export type EvidenceType = 'medical' | 'leaveLetter' | 'activity' | 'other';

export interface UserRecord {
  id: string;
  username: string;
  password: string;
  fullName: string;
  email?: string;
  role: UserRole;
  status: UserStatus;
  classroomId?: string;
  studentId?: string;
  avatarKey: string;
  isPrimaryAccount?: boolean;
}

export interface ClassroomRecord {
  id: string;
  name: string;
  gradeLevel: string;
  advisorName: string;
}

export interface StudentRecord {
  id: string;
  studentCode: string;
  fullName: string;
  classroomId: string;
  avatarKey: string;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  classroomId: string;
  date: string;
  time: string;
  status: AttendanceStatus;
  note: string;
  recordedBy: string;
}

export interface EvidenceRecord {
  id: string;
  studentId: string;
  classroomId: string;
  targetDate: string;
  type: EvidenceType;
  reason: string;
  notifyEmail?: string;
  fileName: string;
  fileMimeType: string;
  fileSizeBytes: number;
  fileDataUrl?: string;
  imageKey?: string;
  status: EvidenceStatus;
  submittedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewerNote: string;
}

export interface SystemSettings {
  systemOwner: string;
  schoolName: string;
  academicYear: string;
  semester: string;
  normalCheckInTime: string;
  lateThresholdMinutes: number;
  maxEvidenceSizeMb: number;
  allowedEvidenceTypes: string[];
  allowRetroactiveEvidence: boolean;
  singleUserFullAccess?: boolean;
}

export interface SetupStatus {
  needsAccountSetup: boolean;
  passwordOnlyReset?: boolean;
  primaryUsername?: string;
  primaryFullName?: string;
}

export type PasswordResetRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'completed';

export interface PasswordResetRequestRecord {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  email?: string;
  roleKey: UserRole;
  status: PasswordResetRequestStatus;
  requestedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewerNote?: string;
  completedAt?: string;
}

export interface ResetPasswordContext {
  hasToken: boolean;
  valid: boolean;
  token?: string;
  userId?: string;
  username?: string;
  fullName?: string;
  errorMessage?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

import type {
  AttendanceRecord,
  ClassroomRecord,
  EvidenceRecord,
  PasswordResetRequestRecord,
  StudentRecord,
  SystemSettings,
  UserRecord,
} from '@/types/common.types';

export interface ServerInitialData {
  settings: SystemSettings | null;
  users: UserRecord[];
  classrooms: ClassroomRecord[];
  students: StudentRecord[];
  attendanceRecords: AttendanceRecord[];
  evidences: EvidenceRecord[];
  passwordResetRequests?: PasswordResetRequestRecord[];
  setupStatus?: {
    needsAccountSetup: boolean;
    passwordOnlyReset?: boolean;
    primaryUsername?: string;
    primaryFullName?: string;
  };
  revision?: string;
  fingerprint?: string;
}

export interface SyncStatusResponse {
  revision: string;
  fingerprint: string;
  setupStatus: {
    needsAccountSetup: boolean;
    passwordOnlyReset?: boolean;
    primaryUsername?: string;
    primaryFullName?: string;
  };
}

export interface ReportingDataResponse {
  dailySummary: {
    date: string;
    classroomId: string;
    classroomName: string;
    totalStudents: number;
    presentCount: number;
    lateCount: number;
    absentCount: number;
    leaveCount: number;
    attendanceRate: number;
  }[];
  studentSummary: {
    studentId: string;
    studentCode: string;
    fullName: string;
    classroomId: string;
    classroomName: string;
    presentCount: number;
    lateCount: number;
    absentCount: number;
    leaveCount: number;
    totalDays: number;
    attendanceRate: number;
  }[];
  evidenceAnalytics: {
    classroomId: string;
    classroomName: string;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    totalCount: number;
    approvalRate: number;
  }[];
  lastSyncedAt: string;
}

export interface ServerAuthResponse {
  success: boolean;
  sessionId?: string;
  user?: UserRecord;
  errorCode?: 'INVALID_CREDENTIALS' | 'ACCOUNT_SUSPENDED';
}

interface GoogleScriptRun {
  withSuccessHandler: <T>(cb: (result: T) => void) => GoogleScriptRun;
  withFailureHandler: (cb: (err: unknown) => void) => GoogleScriptRun;
  authenticateUser: (username: string, password: string) => void;
  completePrimaryAccountSetup: (payload: {
    username: string;
    fullName: string;
    password: string;
  }) => void;
  resetPrimaryAccountSetup: (sessionId: string) => void;
  getSyncStatus: () => void;
  getInitialData: () => void;
  getReportingData: (filters?: {
    classroomId?: string;
    startDate?: string;
    endDate?: string;
  }) => void;
  triggerReportingSync: () => void;
  saveAttendanceRecords: (records: AttendanceRecord[]) => void;
  saveEvidenceRecord: (record: EvidenceRecord) => void;
  updateEvidenceReview: (payload: {
    evidenceId: string;
    status: string;
    reviewerNote: string;
    reviewedBy: string;
    reviewedAt: string;
  }) => void;
  saveUserRecord: (user: UserRecord) => void;
  toggleUserStatusRecord: (userId: string) => void;
  saveClassroomRecord: (classroom: ClassroomRecord) => void;
  saveStudentRecord: (student: StudentRecord) => void;
  saveSystemSettings: (settings: SystemSettings) => void;
  createUserSession: (payload: {
    sessionId: string;
    userId: string;
    username: string;
    role: string;
  }) => void;
  validateUserSession: (sessionId: string) => void;
  invalidateUserSession: (sessionId: string) => void;
  requestPasswordReset: (payload: { identifier: string }) => void;
  approvePasswordResetRequest: (payload: {
    requestId: string;
    sessionId: string;
    appBaseUrl?: string;
  }) => void;
  rejectPasswordResetRequest: (payload: {
    requestId: string;
    sessionId: string;
    reviewerNote?: string;
  }) => void;
  completeUserPasswordReset: (payload: {
    token: string;
    newPassword: string;
  }) => void;
}

declare global {
  interface Window {
    google?: {
      script?: {
        run?: GoogleScriptRun;
        history?: {
          replace?: (
            stateObject: unknown,
            params?: Record<string, string>,
            hash?: string
          ) => void;
        };
      };
    };
  }
}

export function isGasEnvironment(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.google?.script?.run)
  );
}

export function callGas<T>(
  invoke: (runner: GoogleScriptRun) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const runner = window.google?.script?.run;
    if (!runner) {
      reject(new Error('GAS_UNAVAILABLE'));
      return;
    }
    invoke(
      runner
        .withSuccessHandler((res) => resolve(res as T))
        .withFailureHandler((err) => reject(err))
    );
  });
}

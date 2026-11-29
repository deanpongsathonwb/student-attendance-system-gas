import { create } from 'zustand';
import { STORAGE_KEYS } from '@/constants';
import settingsSeed from '@/seed/settings.json';
import usersSeed from '@/seed/users.json';
import classesSeed from '@/seed/classes.json';
import studentsSeed from '@/seed/students.json';
import attendanceSeed from '@/seed/attendance.json';
import evidencesSeed from '@/seed/evidences.json';
import type {
  AttendanceRecord,
  AttendanceStatus,
  ClassroomRecord,
  EvidenceRecord,
  EvidenceStatus,
  EvidenceType,
  PasswordResetRequestRecord,
  StudentRecord,
  SystemSettings,
  UserRecord,
} from '@/types/common.types';
import { formatCurrentDateTime } from '@/utils/format';
import {
  callGas,
  isGasEnvironment,
  type ServerInitialData,
  type SyncStatusResponse,
} from '@/services/gasBridge';

interface PersistedAppData {
  users: UserRecord[];
  classrooms: ClassroomRecord[];
  students: StudentRecord[];
  attendanceRecords: AttendanceRecord[];
  evidences: EvidenceRecord[];
}

interface AttendanceEntryInput {
  studentId: string;
  status: AttendanceStatus;
  note: string;
  time: string;
}

interface SubmitEvidenceInput {
  studentId: string;
  classroomId: string;
  targetDate: string;
  type: EvidenceType;
  reason: string;
  notifyEmail?: string;
  fileName: string;
  fileMimeType: string;
  fileSizeBytes: number;
  fileDataUrl: string;
}

interface AppStoreState extends PersistedAppData {
  settings: SystemSettings;
  isHydrated: boolean;
  isSyncing: boolean;
  lastFingerprint: string | null;
  needsAccountSetup: boolean;
  passwordOnlyReset: boolean;
  primaryUsername: string;
  primaryFullName: string;
  passwordResetRequests: PasswordResetRequestRecord[];
  syncFromServer: (options?: { silent?: boolean }) => Promise<void>;
  checkAndSyncFromServer: () => Promise<void>;
  saveClassroomAttendance: (
    classroomId: string,
    date: string,
    entries: AttendanceEntryInput[],
    recordedBy: string
  ) => Promise<void>;
  submitEvidence: (input: SubmitEvidenceInput) => Promise<EvidenceRecord>;
  reviewEvidence: (
    evidenceId: string,
    decision: Extract<EvidenceStatus, 'approved' | 'rejected'>,
    reviewerNote: string,
    reviewedBy: string
  ) => Promise<void>;
  saveUser: (
    payload: Omit<UserRecord, 'id' | 'status' | 'avatarKey'> & { id?: string }
  ) => Promise<void>;
  toggleUserStatus: (userId: string) => Promise<void>;
  addClassroom: (payload: Omit<ClassroomRecord, 'id'>) => Promise<void>;
  addStudent: (payload: Omit<StudentRecord, 'id' | 'avatarKey'>) => Promise<void>;
  updateSettings: (next: SystemSettings) => Promise<void>;
  requestPasswordReset: (
    identifier: string
  ) => Promise<{ success: boolean; message?: string }>;
  approvePasswordResetRequest: (
    requestId: string,
    sessionId: string
  ) => Promise<{ success: boolean; message?: string; recipient?: string }>;
  rejectPasswordResetRequest: (
    requestId: string,
    sessionId: string,
    reviewerNote?: string
  ) => Promise<{ success: boolean; message?: string }>;
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

function loadSettings(): SystemSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (raw) {
      return JSON.parse(raw) as SystemSettings;
    }
  } catch {
    // ใช้ค่าตั้งต้นจาก seed เมื่ออ่าน localStorage ไม่ได้
  }
  return settingsSeed as SystemSettings;
}

function loadAppData(): PersistedAppData {
  if (isGasEnvironment()) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DATA);
      if (raw) {
        return JSON.parse(raw) as PersistedAppData;
      }
    } catch {
      // ใช้ข้อมูลว่างเริ่มต้นเมื่ออ่าน localStorage ใน GAS ไม่ได้
    }
    return {
      users: [],
      classrooms: [],
      students: [],
      attendanceRecords: [],
      evidences: [],
    };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DATA);
    if (raw) {
      return JSON.parse(raw) as PersistedAppData;
    }
  } catch {
    // ใช้ข้อมูลเริ่มต้นจาก seed เมื่ออ่าน localStorage ไม่ได้
  }
  return {
    users: usersSeed as UserRecord[],
    classrooms: classesSeed as ClassroomRecord[],
    students: studentsSeed as StudentRecord[],
    attendanceRecords: attendanceSeed as AttendanceRecord[],
    evidences: evidencesSeed as EvidenceRecord[],
  };
}

function persistAppData(data: PersistedAppData): void {
  try {
    localStorage.setItem(STORAGE_KEYS.DATA, JSON.stringify(data));
  } catch {
    // ข้ามข้อผิดพลาดกรณีพื้นที่จัดเก็บเต็มเมื่ออัปโหลดไฟล์ขนาดใหญ่
  }
}

const initialData = loadAppData();

export const useAppStore = create<AppStoreState>((set, get) => ({
  ...initialData,
  settings: loadSettings(),
  isHydrated: !isGasEnvironment(),
  isSyncing: false,
  lastFingerprint: null,
  needsAccountSetup: false,
  passwordOnlyReset: false,
  primaryUsername: '',
  primaryFullName: '',
  passwordResetRequests: [],

  checkAndSyncFromServer: async () => {
    if (!isGasEnvironment() || get().isSyncing) return;
    try {
      const status = await callGas<SyncStatusResponse>((r) =>
        r.getSyncStatus()
      );
      if (!status) return;
      if (status.setupStatus?.needsAccountSetup) {
        set({
          needsAccountSetup: true,
          passwordOnlyReset: Boolean(status.setupStatus.passwordOnlyReset),
          primaryUsername: status.setupStatus.primaryUsername ?? '',
          primaryFullName: status.setupStatus.primaryFullName ?? '',
        });
      }
      if (
        get().lastFingerprint === null ||
        status.fingerprint !== get().lastFingerprint
      ) {
        await get().syncFromServer({ silent: true });
      }
    } catch {
      // ข้ามข้อผิดพลาดชั่วคราวระหว่างตรวจสอบสถานะการซิงก์พื้นหลัง
    }
  },

  syncFromServer: async (options) => {
    if (!isGasEnvironment()) {
      set({ isHydrated: true, isSyncing: false });
      return;
    }
    const isSilent = Boolean(options?.silent);
    if (!isSilent) {
      set({ isSyncing: true });
    }
    try {
      const serverData = await callGas<ServerInitialData>((r) =>
        r.getInitialData()
      );
      if (serverData) {
        const nextData: PersistedAppData = {
          users: dedupeById(serverData.users ?? []),
          classrooms: dedupeById(serverData.classrooms ?? []),
          students: dedupeById(serverData.students ?? []),
          attendanceRecords: dedupeById(serverData.attendanceRecords ?? []),
          evidences: dedupeById(serverData.evidences ?? []),
        };
        persistAppData(nextData);
        if (serverData.settings) {
          try {
            localStorage.setItem(
              STORAGE_KEYS.SETTINGS,
              JSON.stringify(serverData.settings)
            );
          } catch {
            // ข้ามข้อผิดพลาดของ localStorage ภายใน iframe ที่ถูกจำกัดสิทธิ์
          }
        }
        set({
          ...nextData,
          passwordResetRequests: dedupeById(
            serverData.passwordResetRequests ?? []
          ),
          settings: serverData.settings ?? get().settings,
          lastFingerprint: serverData.fingerprint ?? get().lastFingerprint,
          needsAccountSetup: Boolean(serverData.setupStatus?.needsAccountSetup),
          passwordOnlyReset: Boolean(serverData.setupStatus?.passwordOnlyReset),
          primaryUsername: serverData.setupStatus?.primaryUsername ?? '',
          primaryFullName: serverData.setupStatus?.primaryFullName ?? '',
        });
      }
    } finally {
      set({ isHydrated: true, isSyncing: false });
    }
  },

  saveClassroomAttendance: async (classroomId, date, entries, recordedBy) => {
    const current = get().attendanceRecords;
    const filtered = current.filter(
      (rec) => !(rec.classroomId === classroomId && rec.date === date)
    );
    const updated: AttendanceRecord[] = entries.map((entry, index) => ({
      id: `att_${date}_${entry.studentId}_${index}`,
      studentId: entry.studentId,
      classroomId,
      date,
      time: entry.time,
      status: entry.status,
      note: entry.note,
      recordedBy,
    }));
    const nextRecords = [...filtered, ...updated];
    const nextState: PersistedAppData = {
      users: get().users,
      classrooms: get().classrooms,
      students: get().students,
      attendanceRecords: nextRecords,
      evidences: get().evidences,
    };
    persistAppData(nextState);
    set({ attendanceRecords: nextRecords });
    if (isGasEnvironment()) {
      await callGas((r) => r.saveAttendanceRecords(updated));
    }
  },

  submitEvidence: async (input) => {
    const newEvidence: EvidenceRecord = {
      id: `evd_${Date.now()}`,
      studentId: input.studentId,
      classroomId: input.classroomId,
      targetDate: input.targetDate,
      type: input.type,
      reason: input.reason,
      notifyEmail: input.notifyEmail || undefined,
      fileName: input.fileName,
      fileMimeType: input.fileMimeType,
      fileSizeBytes: input.fileSizeBytes,
      fileDataUrl: input.fileDataUrl,
      status: 'pending',
      submittedAt: formatCurrentDateTime(),
      reviewerNote: '',
    };
    const nextEvidences = [newEvidence, ...get().evidences];
    const nextState: PersistedAppData = {
      users: get().users,
      classrooms: get().classrooms,
      students: get().students,
      attendanceRecords: get().attendanceRecords,
      evidences: nextEvidences,
    };
    persistAppData(nextState);
    set({ evidences: nextEvidences });
    if (isGasEnvironment()) {
      await callGas((r) => r.saveEvidenceRecord(newEvidence));
      await get().syncFromServer();
    }
    return newEvidence;
  },

  reviewEvidence: async (evidenceId, decision, reviewerNote, reviewedBy) => {
    const reviewedAt = formatCurrentDateTime();
    let reviewedItem: EvidenceRecord | undefined;

    const nextEvidences = get().evidences.map((item) => {
      if (item.id !== evidenceId) return item;
      reviewedItem = {
        ...item,
        status: decision,
        reviewerNote,
        reviewedBy,
        reviewedAt,
      };
      return reviewedItem;
    });

    let nextAttendance = get().attendanceRecords;
    if (decision === 'approved' && reviewedItem) {
      const target = reviewedItem;
      const existingIndex = nextAttendance.findIndex(
        (rec) => rec.studentId === target.studentId && rec.date === target.targetDate
      );
      if (existingIndex >= 0) {
        nextAttendance = nextAttendance.map((rec, idx) =>
          idx === existingIndex
            ? {
                ...rec,
                status: rec.status === 'absent' ? 'leave' : rec.status,
                note: target.reason,
              }
            : rec
        );
      } else {
        nextAttendance = [
          ...nextAttendance,
          {
            id: `att_${target.targetDate}_${target.studentId}_evd`,
            studentId: target.studentId,
            classroomId: target.classroomId,
            date: target.targetDate,
            time: get().settings.normalCheckInTime,
            status: 'leave',
            note: target.reason,
            recordedBy: reviewedBy,
          },
        ];
      }
    }

    const nextState: PersistedAppData = {
      users: get().users,
      classrooms: get().classrooms,
      students: get().students,
      attendanceRecords: nextAttendance,
      evidences: nextEvidences,
    };
    persistAppData(nextState);
    set({ evidences: nextEvidences, attendanceRecords: nextAttendance });
    if (isGasEnvironment()) {
      await callGas((r) =>
        r.updateEvidenceReview({
          evidenceId,
          status: decision,
          reviewerNote,
          reviewedBy,
          reviewedAt,
        })
      );
    }
  },

  saveUser: async (payload) => {
    const currentUsers = get().users;
    let nextUsers: UserRecord[];

    if (payload.id) {
      nextUsers = currentUsers.map((u) =>
        u.id === payload.id
          ? {
              ...u,
              username: payload.username,
              password: payload.password,
              fullName: payload.fullName,
              email: payload.email || undefined,
              role: payload.role,
              classroomId: payload.classroomId || undefined,
              studentId: payload.studentId || undefined,
            }
          : u
      );
    } else {
      const avatarKey =
        payload.role === 'teacher'
          ? 'teacher_01'
          : payload.role === 'admin'
            ? 'admin_01'
            : 'student_01';
      const newUser: UserRecord = {
        id: `usr_${Date.now()}`,
        username: payload.username,
        password: payload.password,
        fullName: payload.fullName,
        email: payload.email || undefined,
        role: payload.role,
        status: 'active',
        classroomId: payload.classroomId || undefined,
        studentId: payload.studentId || undefined,
        avatarKey,
      };
      nextUsers = [...currentUsers, newUser];
    }

    const nextState: PersistedAppData = {
      users: nextUsers,
      classrooms: get().classrooms,
      students: get().students,
      attendanceRecords: get().attendanceRecords,
      evidences: get().evidences,
    };
    persistAppData(nextState);
    set({ users: nextUsers });
    if (isGasEnvironment()) {
      const targetUser = payload.id
        ? nextUsers.find((u) => u.id === payload.id)
        : nextUsers[nextUsers.length - 1];
      if (targetUser) {
        await callGas((r) =>
          r.saveUserRecord({
            ...targetUser,
            email: targetUser.email ?? '',
          })
        );
        await get().syncFromServer({ silent: true });
      }
    }
  },

  toggleUserStatus: async (userId) => {
    const nextUsers = get().users.map((u) =>
      u.id === userId
        ? { ...u, status: u.status === 'active' ? ('suspended' as const) : ('active' as const) }
        : u
    );
    const nextState: PersistedAppData = {
      users: nextUsers,
      classrooms: get().classrooms,
      students: get().students,
      attendanceRecords: get().attendanceRecords,
      evidences: get().evidences,
    };
    persistAppData(nextState);
    set({ users: nextUsers });
    if (isGasEnvironment()) {
      await callGas((r) => r.toggleUserStatusRecord(userId));
    }
  },

  addClassroom: async (payload) => {
    const newClassroom: ClassroomRecord = {
      id: `cls_${Date.now()}`,
      ...payload,
    };
    const nextClassrooms = [...get().classrooms, newClassroom];
    const nextState: PersistedAppData = {
      users: get().users,
      classrooms: nextClassrooms,
      students: get().students,
      attendanceRecords: get().attendanceRecords,
      evidences: get().evidences,
    };
    persistAppData(nextState);
    set({ classrooms: nextClassrooms });
    if (isGasEnvironment()) {
      await callGas((r) => r.saveClassroomRecord(newClassroom));
    }
  },

  addStudent: async (payload) => {
    const newStudent: StudentRecord = {
      id: `std_${Date.now()}`,
      ...payload,
      avatarKey: 'student_01',
    };
    const nextStudents = [...get().students, newStudent];
    const nextState: PersistedAppData = {
      users: get().users,
      classrooms: get().classrooms,
      students: nextStudents,
      attendanceRecords: get().attendanceRecords,
      evidences: get().evidences,
    };
    persistAppData(nextState);
    set({ students: nextStudents });
    if (isGasEnvironment()) {
      await callGas((r) => r.saveStudentRecord(newStudent));
    }
  },

  updateSettings: async (next) => {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
    } catch {
      // ข้ามข้อผิดพลาดของ localStorage ภายใน iframe ที่ถูกจำกัดสิทธิ์
    }
    set({ settings: next });
    if (isGasEnvironment()) {
      await callGas((r) => r.saveSystemSettings(next));
    }
  },

  requestPasswordReset: async (identifier) => {
    if (isGasEnvironment()) {
      const res = await callGas<{ success: boolean; message?: string }>((r) =>
        r.requestPasswordReset({ identifier })
      );
      await get().syncFromServer({ silent: true });
      return res;
    }
    const clean = identifier.trim().toLowerCase();
    const matched = get().users.find(
      (u) =>
        u.username.toLowerCase() === clean ||
        (u.email && u.email.toLowerCase() === clean)
    );
    if (!matched) {
      return {
        success: false,
        message: 'ไม่พบบัญชีผู้ใช้ที่ตรงกับชื่อผู้ใช้หรืออีเมลนี้',
      };
    }
    const nextReq: PasswordResetRequestRecord = {
      id: `pwr-${Date.now()}`,
      userId: matched.id,
      username: matched.username,
      fullName: matched.fullName,
      email: matched.email ?? '',
      roleKey: matched.role,
      status: 'pending',
      requestedAt: formatCurrentDateTime(),
    };
    set({
      passwordResetRequests: [...get().passwordResetRequests, nextReq],
    });
    return {
      success: true,
      message:
        'ส่งคำขอรีเซ็ตรหัสผ่านไปยังผู้ดูแลระบบแล้ว กรุณารอการอนุมัติและตรวจสอบอีเมลของคุณ',
    };
  },

  approvePasswordResetRequest: async (requestId, sessionId) => {
    if (isGasEnvironment()) {
      const res = await callGas<{
        success: boolean;
        message?: string;
        recipient?: string;
      }>((r) =>
        r.approvePasswordResetRequest({
          requestId,
          sessionId,
          appBaseUrl: window.location.origin + window.location.pathname,
        })
      );
      if (res.success) {
        await get().syncFromServer({ silent: true });
      }
      return res;
    }
    set({
      passwordResetRequests: get().passwordResetRequests.map((req) =>
        req.id === requestId ? { ...req, status: 'approved' } : req
      ),
    });
    return { success: true };
  },

  rejectPasswordResetRequest: async (requestId, sessionId, reviewerNote) => {
    if (isGasEnvironment()) {
      const res = await callGas<{ success: boolean; message?: string }>((r) =>
        r.rejectPasswordResetRequest({ requestId, sessionId, reviewerNote })
      );
      if (res.success) {
        await get().syncFromServer({ silent: true });
      }
      return res;
    }
    set({
      passwordResetRequests: get().passwordResetRequests.map((req) =>
        req.id === requestId ? { ...req, status: 'rejected' } : req
      ),
    });
    return { success: true };
  },
}));

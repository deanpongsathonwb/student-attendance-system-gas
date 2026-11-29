import { create } from 'zustand';
import { STORAGE_KEYS, UI } from '@/constants';
import {
  callGas,
  isGasEnvironment,
  type ServerAuthResponse,
} from '@/services/gasBridge';
import type {
  ResetPasswordContext,
  SetupStatus,
  UserRecord,
} from '@/types/common.types';
import { useAppStore } from './app.store';

interface AuthSession {
  userId: string;
  sessionId?: string;
}

interface AuthResult {
  success: boolean;
  errorMessage?: string;
}

interface AuthStoreState {
  currentUserId: string | null;
  sessionId: string | null;
  currentUser: UserRecord | null;
  needsAccountSetup: boolean;
  passwordOnlyReset: boolean;
  primaryUsername: string;
  primaryFullName: string;
  resetContext: ResetPasswordContext;
  clearResetContext: () => void;
  completeUserPasswordReset: (payload: {
    token: string;
    newPassword: string;
  }) => Promise<AuthResult>;
  setNeedsAccountSetup: (val: boolean) => void;
  completePrimarySetup: (payload: {
    username: string;
    fullName: string;
    password: string;
  }) => Promise<AuthResult>;
  resetPrimarySetup: () => Promise<AuthResult>;
  login: (username: string, password: string) => Promise<AuthResult>;
  logout: () => void;
  getCurrentUser: () => UserRecord | null;
}

function readInjectedSetupStatus(): SetupStatus {
  if (typeof document === 'undefined') {
    return { needsAccountSetup: false };
  }
  try {
    const el = document.getElementById('app-setup-status');
    if (!el || !el.textContent) return { needsAccountSetup: false };
    return JSON.parse(el.textContent) as SetupStatus;
  } catch {
    return { needsAccountSetup: false };
  }
}

function readInjectedResetContext(): ResetPasswordContext {
  if (typeof document === 'undefined') {
    return { hasToken: false, valid: false };
  }
  try {
    const el = document.getElementById('app-reset-context');
    if (!el || !el.textContent) return { hasToken: false, valid: false };
    return JSON.parse(el.textContent) as ResetPasswordContext;
  } catch {
    return { hasToken: false, valid: false };
  }
}

function loadSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTH);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed.userId ? parsed : null;
  } catch {
    return null;
  }
}

function saveSession(session: AuthSession): void {
  try {
    localStorage.setItem(STORAGE_KEYS.AUTH, JSON.stringify(session));
  } catch {
    // ข้ามข้อผิดพลาดของ localStorage ภายใน iframe ที่ถูกจำกัดสิทธิ์
  }
}

function clearSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.AUTH);
  } catch {
    // ข้ามข้อผิดพลาดของ localStorage ภายใน iframe ที่ถูกจำกัดสิทธิ์
  }
}

function resolveActiveUser(userId: string | null): UserRecord | null {
  if (!userId) return null;
  const users = useAppStore.getState().users;
  return users.find((u) => u.id === userId && u.status === 'active') ?? null;
}

function clearGasResetUrlParam(): void {
  try {
    window.google?.script?.history?.replace?.(null, {}, '');
  } catch {
    // ข้ามข้อผิดพลาดหากไม่ได้รันในบริบท GAS history
  }
}

const initialSetupStatus = readInjectedSetupStatus();
const rawResetContext = readInjectedResetContext();
const initialNeedsSetup = Boolean(initialSetupStatus.needsAccountSetup);
const existingSession = initialNeedsSetup ? null : loadSession();
const shouldForceResetPage =
  !initialNeedsSetup &&
  (rawResetContext.valid || (rawResetContext.hasToken && !existingSession));
const initialResetContext: ResetPasswordContext = shouldForceResetPage
  ? rawResetContext
  : { hasToken: false, valid: false };
if (initialNeedsSetup || rawResetContext.valid) {
  clearSession();
}
if (!shouldForceResetPage && rawResetContext.hasToken && existingSession) {
  clearGasResetUrlParam();
}
const initialSession =
  initialNeedsSetup || shouldForceResetPage ? null : existingSession;

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  currentUserId: initialSession?.userId ?? null,
  sessionId: initialSession?.sessionId ?? null,
  currentUser:
    initialNeedsSetup || shouldForceResetPage
      ? null
      : resolveActiveUser(initialSession?.userId ?? null),
  needsAccountSetup: initialNeedsSetup,
  passwordOnlyReset: Boolean(initialSetupStatus.passwordOnlyReset),
  primaryUsername: initialSetupStatus.primaryUsername ?? '',
  primaryFullName: initialSetupStatus.primaryFullName ?? '',
  resetContext: initialResetContext,

  clearResetContext: () => {
    clearGasResetUrlParam();
    set({ resetContext: { hasToken: false, valid: false } });
  },

  completeUserPasswordReset: async (payload) => {
    if (isGasEnvironment()) {
      const res = await callGas<{ success: boolean; message?: string }>((r) =>
        r.completeUserPasswordReset(payload)
      );
      if (!res.success) {
        return {
          success: false,
          errorMessage: res.message ?? 'ไม่สามารถตั้งรหัสผ่านใหม่ได้',
        };
      }
      clearGasResetUrlParam();
      set({ resetContext: { hasToken: false, valid: false } });
      await useAppStore.getState().syncFromServer({ silent: true });
      return { success: true };
    }
    clearGasResetUrlParam();
    set({ resetContext: { hasToken: false, valid: false } });
    return { success: true };
  },

  setNeedsAccountSetup: (val) => {
    if (val) {
      clearSession();
      set({
        needsAccountSetup: true,
        currentUserId: null,
        sessionId: null,
        currentUser: null,
      });
    } else {
      set({ needsAccountSetup: false });
    }
  },

  completePrimarySetup: async (payload) => {
    if (isGasEnvironment()) {
      const res = await callGas<ServerAuthResponse>((r) =>
        r.completePrimaryAccountSetup(payload)
      );
      if (!res.success || !res.user) {
        return {
          success: false,
          errorMessage: UI.auth.setupError,
        };
      }
      const sid = res.sessionId ?? `sess_${Date.now()}`;
      saveSession({ userId: res.user.id, sessionId: sid });
      set({
        needsAccountSetup: false,
        currentUserId: res.user.id,
        sessionId: sid,
        currentUser: res.user,
      });
      await useAppStore.getState().syncFromServer();
      return { success: true };
    }

    set({ needsAccountSetup: false });
    return { success: true };
  },

  resetPrimarySetup: async () => {
    const sid = get().sessionId ?? '';
    if (isGasEnvironment()) {
      const res = await callGas<{ success: boolean }>((r) =>
        r.resetPrimaryAccountSetup(sid)
      );
      if (!res.success) {
        return { success: false, errorMessage: UI.auth.setupError };
      }
    }
    clearSession();
    set({
      needsAccountSetup: true,
      currentUserId: null,
      sessionId: null,
      currentUser: null,
    });
    return { success: true };
  },

  login: async (username, password) => {
    if (isGasEnvironment()) {
      const res = await callGas<ServerAuthResponse>((r) =>
        r.authenticateUser(username.trim(), password)
      );
      if (!res.success || !res.user) {
        return {
          success: false,
          errorMessage:
            res.errorCode === 'ACCOUNT_SUSPENDED'
              ? UI.auth.accountSuspended
              : UI.auth.invalidCredentials,
        };
      }
      const sid = res.sessionId ?? `sess_${Date.now()}`;
      saveSession({ userId: res.user.id, sessionId: sid });
      set({
        currentUserId: res.user.id,
        sessionId: sid,
        currentUser: res.user,
      });
      return { success: true };
    }

    const users = useAppStore.getState().users;
    const matched = users.find(
      (u) => u.username === username.trim() && u.password === password
    );

    if (!matched) {
      return { success: false, errorMessage: UI.auth.invalidCredentials };
    }

    if (matched.status === 'suspended') {
      return { success: false, errorMessage: UI.auth.accountSuspended };
    }

    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    saveSession({ userId: matched.id, sessionId });
    set({ currentUserId: matched.id, sessionId, currentUser: matched });
    return { success: true };
  },

  logout: () => {
    const activeSessionId = get().sessionId;
    clearSession();
    set({ currentUserId: null, sessionId: null, currentUser: null });
    if (isGasEnvironment() && activeSessionId) {
      void callGas((r) => r.invalidateUserSession(activeSessionId)).catch(
        () => {}
      );
    }
  },

  getCurrentUser: () => get().currentUser,
}));

useAppStore.subscribe((state) => {
  const { currentUserId, currentUser, needsAccountSetup } =
    useAuthStore.getState();
  if (state.needsAccountSetup && !needsAccountSetup) {
    clearSession();
    useAuthStore.setState({
      needsAccountSetup: true,
      passwordOnlyReset: state.passwordOnlyReset,
      primaryUsername: state.primaryUsername,
      primaryFullName: state.primaryFullName,
      currentUserId: null,
      sessionId: null,
      currentUser: null,
    });
    return;
  }
  if (!state.needsAccountSetup && needsAccountSetup && state.isHydrated) {
    useAuthStore.setState({ needsAccountSetup: false });
  }
  if (!currentUserId) return;
  const updated =
    state.users.find((u) => u.id === currentUserId && u.status === 'active') ??
    null;
  if (updated !== currentUser) {
    useAuthStore.setState({
      currentUser: updated,
      currentUserId: updated ? currentUserId : null,
      sessionId: updated ? useAuthStore.getState().sessionId : null,
    });
    if (!updated) {
      clearSession();
    }
  }
});

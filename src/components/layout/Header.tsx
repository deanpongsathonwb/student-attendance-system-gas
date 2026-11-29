import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Bell, Check, Loader2, MailWarning, X } from 'lucide-react';
import { ROUTES, UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { useUiStore } from '@/stores/ui.store';
import { Button } from '@/components/ui/Button';

const routeTitleMap: Record<string, string> = {
  [ROUTES.TEACHER.DASHBOARD]: UI.teacher.dashboard.title,
  [ROUTES.TEACHER.CHECK_IN]: UI.teacher.checkIn.title,
  [ROUTES.TEACHER.EVIDENCES]: UI.teacher.evidences.title,
  [ROUTES.TEACHER.REPORTS]: UI.teacher.reports.title,
  [ROUTES.STUDENT.OVERVIEW]: UI.student.overview.title,
  [ROUTES.STUDENT.HISTORY]: UI.student.history.title,
  [ROUTES.STUDENT.MY_EVIDENCES]: UI.student.myEvidences.title,
  [ROUTES.ADMIN.USERS]: UI.admin.users.title,
  [ROUTES.ADMIN.ROSTER]: UI.admin.roster.title,
  [ROUTES.ADMIN.SETTINGS]: UI.admin.settings.title,
};

const roleLabelMap: Record<string, string> = {
  admin: 'ผู้ดูแลระบบ',
  teacher: 'ครู',
  student: 'นักเรียน',
};

const statusLabelMap: Record<string, string> = {
  approved: 'อนุมัติแล้ว (ส่งอีเมลแล้ว)',
  rejected: 'ปฏิเสธแล้ว',
  completed: 'ตั้งรหัสผ่านใหม่แล้ว',
};

export function Header() {
  const { pathname } = useLocation();
  const settings = useAppStore((s) => s.settings);
  const isHydrated = useAppStore((s) => s.isHydrated);
  const isSyncing = useAppStore((s) => s.isSyncing);
  const passwordResetRequests = useAppStore((s) => s.passwordResetRequests);
  const approvePasswordResetRequest = useAppStore(
    (s) => s.approvePasswordResetRequest
  );
  const rejectPasswordResetRequest = useAppStore(
    (s) => s.rejectPasswordResetRequest
  );
  const currentUser = useAuthStore((s) => s.currentUser);
  const sessionId = useAuthStore((s) => s.sessionId);
  const addToast = useUiStore((s) => s.addToast);

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const canManageResetRequests = Boolean(
    currentUser &&
      (currentUser.role === 'admin' || currentUser.isPrimaryAccount)
  );
  const pendingRequests = passwordResetRequests.filter(
    (r) => r.status === 'pending'
  );
  const recentProcessed = passwordResetRequests
    .filter((r) => r.status !== 'pending')
    .slice(-5)
    .reverse();

  useEffect(() => {
    if (!isNotifOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        notifRef.current &&
        !notifRef.current.contains(event.target as Node)
      ) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isNotifOpen]);

  const handleApprove = async (requestId: string) => {
    if (!sessionId) return;
    setProcessingId(requestId);
    try {
      const res = await approvePasswordResetRequest(requestId, sessionId);
      if (res.success) {
        addToast(
          'success',
          res.recipient
            ? `อนุมัติและส่งลิงก์รีเซ็ตรหัสผ่านไปยัง ${res.recipient} แล้ว`
            : 'อนุมัติคำขอและส่งอีเมลแจ้งเตือนแล้ว'
        );
      } else {
        addToast('error', res.message ?? 'ไม่สามารถอนุมัติคำขอได้');
      }
    } catch {
      addToast('error', 'เกิดข้อผิดพลาดในการอนุมัติคำขอ');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (requestId: string) => {
    if (!sessionId) return;
    setProcessingId(requestId);
    try {
      const res = await rejectPasswordResetRequest(requestId, sessionId);
      if (res.success) {
        addToast('info', 'ปฏิเสธคำขอรีเซ็ตรหัสผ่านแล้ว');
      } else {
        addToast('error', res.message ?? 'ไม่สามารถปฏิเสธคำขอได้');
      }
    } catch {
      addToast('error', 'เกิดข้อผิดพลาดในการปฏิเสธคำขอ');
    } finally {
      setProcessingId(null);
    }
  };

  const pageTitle = routeTitleMap[pathname] ?? UI.system.name;

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-8">
      <div className="flex min-w-0 items-center gap-3">
        <h2 className="truncate text-lg font-semibold text-slate-900">
          {pageTitle}
        </h2>
        {isHydrated && isSyncing && (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>{UI.common.loading.syncing}</span>
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3 text-xs font-medium text-slate-600">
        {canManageResetRequests && (
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setIsNotifOpen((prev) => !prev)}
              aria-label="การแจ้งเตือนคำขอรีเซ็ตรหัสผ่าน"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <Bell className="h-4 w-4" />
              {pendingRequests.length > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {pendingRequests.length}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 z-50 mt-2 w-96 rounded-xl border border-slate-200 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      คำขอรีเซ็ตรหัสผ่าน
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      รออนุมัติ {pendingRequests.length} รายการ
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsNotifOpen(false)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
                  {pendingRequests.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-500">
                      ไม่มีคำขอรีเซ็ตรหัสผ่านที่รออนุมัติ
                    </div>
                  ) : (
                    pendingRequests.map((req) => (
                      <div key={req.id} className="space-y-2 px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {req.fullName}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              @{req.username} ·{' '}
                              {roleLabelMap[req.roleKey] ?? req.roleKey}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                            รออนุมัติ
                          </span>
                        </div>

                        {req.email ? (
                          <p className="truncate text-xs text-slate-600">
                            อีเมล: {req.email}
                          </p>
                        ) : (
                          <p className="flex items-center gap-1 text-xs text-rose-600">
                            <MailWarning className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              ผู้ใช้ยังไม่มีอีเมล กรุณาเพิ่มอีเมลในหน้าจัดการผู้ใช้ก่อน
                            </span>
                          </p>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={processingId === req.id}
                            onClick={() => void handleReject(req.id)}
                          >
                            ปฏิเสธ
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            isLoading={processingId === req.id}
                            disabled={!req.email}
                            onClick={() => void handleApprove(req.id)}
                          >
                            <Check className="mr-1 h-3.5 w-3.5" />
                            อนุมัติและส่งอีเมล
                          </Button>
                        </div>
                      </div>
                    ))
                  )}

                  {recentProcessed.length > 0 && (
                    <div className="bg-slate-50 px-4 py-2.5">
                      <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                        รายการล่าสุดที่ดำเนินการแล้ว
                      </p>
                      <div className="space-y-1.5">
                        {recentProcessed.map((req) => (
                          <div
                            key={req.id}
                            className="flex items-center justify-between text-xs text-slate-600"
                          >
                            <span className="truncate">
                              {req.fullName} (@{req.username})
                            </span>
                            <span className="shrink-0 text-[11px] text-slate-500">
                              {statusLabelMap[req.status] ?? req.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        <span className="rounded-lg bg-slate-100 px-3 py-1.5">
          {settings.schoolName}
        </span>
        <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-blue-700">
          {UI.common.labels.semester}
          {settings.semester}
          {UI.common.punctuation.slash}
          {settings.academicYear}
        </span>
      </div>
    </header>
  );
}

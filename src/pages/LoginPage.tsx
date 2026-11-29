import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import {
  forgotPasswordSchema,
  loginSchema,
  type ForgotPasswordFormValues,
  type LoginFormValues,
} from '@/validations/forms/schemas';
import { createZodResolver } from '@/utils/zodResolver';
import { getAppLogoSrc } from '@/utils/logo';
import { getDefaultRouteForRole } from '@/routes/guards/RouteGuards';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/feedback/Alert';
import { Modal } from '@/components/dialogs/Modal';

export function LoginPage() {
  const navigate = useNavigate();
  const settings = useAppStore((s) => s.settings);
  const requestPasswordReset = useAppStore((s) => s.requestPasswordReset);
  const login = useAuthStore((s) => s.login);
  const [authError, setAuthError] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [isSubmittingForgot, setIsSubmittingForgot] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: createZodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  const forgotForm = useForm<ForgotPasswordFormValues>({
    resolver: createZodResolver(forgotPasswordSchema),
    defaultValues: {
      identifier: '',
    },
  });

  const handleOpenForgot = () => {
    setForgotFeedback(null);
    forgotForm.reset({ identifier: '' });
    setIsForgotOpen(true);
  };

  const onSubmitForgot = async (values: ForgotPasswordFormValues) => {
    setForgotFeedback(null);
    setIsSubmittingForgot(true);
    try {
      const res = await requestPasswordReset(values.identifier);
      if (res.success) {
        setForgotFeedback({
          type: 'success',
          message:
            res.message ??
            'ส่งคำขอรีเซ็ตรหัสผ่านไปยังผู้ดูแลระบบแล้ว กรุณารอการอนุมัติและตรวจสอบอีเมลของคุณ',
        });
        forgotForm.reset({ identifier: '' });
      } else {
        setForgotFeedback({
          type: 'error',
          message: res.message ?? 'ไม่สามารถส่งคำขอรีเซ็ตรหัสผ่านได้',
        });
      }
    } catch {
      setForgotFeedback({
        type: 'error',
        message: 'เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setIsSubmittingForgot(false);
    }
  };

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError('');
    setIsAuthenticating(true);
    try {
      const result = await login(values.username, values.password);
      if (!result.success) {
        setAuthError(result.errorMessage ?? UI.auth.invalidCredentials);
        return;
      }
      const loggedInUser = useAuthStore.getState().currentUser;
      if (loggedInUser) {
        navigate(getDefaultRouteForRole(loggedInUser.role), { replace: true });
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-8">
      <Card className="w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3.5 border-b border-slate-200 pb-5">
          <img
            src={getAppLogoSrc()}
            alt={UI.system.name}
            className="h-11 w-11 shrink-0 rounded-xl"
          />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-slate-900">
              {UI.system.name}
            </h1>
            <p className="truncate text-xs text-slate-500">
              {settings.systemOwner}
            </p>
          </div>
        </div>

        <h2 className="text-base font-semibold text-slate-900">
          {UI.auth.loginTitle}
        </h2>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.auth.usernameLabel}
            </label>
            <input
              type="text"
              autoComplete="username"
              {...register('username')}
              placeholder={UI.auth.usernamePlaceholder}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {errors.username && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.username.message}
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-sm font-medium text-slate-700">
                {UI.auth.passwordLabel}
              </label>
              <button
                type="button"
                onClick={handleOpenForgot}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
              >
                ลืมรหัสผ่าน?
              </button>
            </div>
            <input
              type="password"
              autoComplete="current-password"
              {...register('password')}
              placeholder={UI.auth.passwordPlaceholder}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.password.message}
              </p>
            )}
          </div>

          {authError && <Alert variant="error">{authError}</Alert>}

          <Button
            type="submit"
            isLoading={isAuthenticating}
            loadingText={UI.common.loading.authenticating}
            className="w-full py-2.5"
          >
            {UI.common.actions.login}
          </Button>
        </form>
      </Card>

      <Modal
        isOpen={isForgotOpen}
        onClose={() => setIsForgotOpen(false)}
        title="แจ้งลืมรหัสผ่าน"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={forgotForm.handleSubmit(onSubmitForgot)}
          className="space-y-4"
        >
          <p className="text-sm text-slate-600">
            กรอกชื่อผู้ใช้หรืออีเมลที่ลงทะเบียนไว้ คำขอจะถูกส่งไปยังผู้ดูแลระบบเพื่ออนุมัติ
            เมื่ออนุมัติแล้วระบบจะส่งลิงก์ตั้งรหัสผ่านใหม่ไปยังอีเมลของคุณ
          </p>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              ชื่อผู้ใช้ หรือ อีเมล
            </label>
            <input
              type="text"
              {...forgotForm.register('identifier')}
              placeholder="เช่น teacher01 หรือ user@example.com"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {forgotForm.formState.errors.identifier && (
              <p className="mt-1 text-xs text-rose-600">
                {forgotForm.formState.errors.identifier.message}
              </p>
            )}
          </div>

          {forgotFeedback && (
            <Alert variant={forgotFeedback.type}>
              {forgotFeedback.message}
            </Alert>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsForgotOpen(false)}
            >
              ปิด
            </Button>
            <Button
              type="submit"
              isLoading={isSubmittingForgot}
              loadingText="กำลังส่งคำขอ..."
            >
              ส่งคำขอรีเซ็ตรหัสผ่าน
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

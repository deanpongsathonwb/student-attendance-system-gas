import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { ROUTES, UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { useUiStore } from '@/stores/ui.store';
import {
  primaryPasswordOnlySchema,
  type PrimaryPasswordOnlyFormValues,
} from '@/validations/forms/schemas';
import { createZodResolver } from '@/utils/zodResolver';
import { getAppLogoSrc } from '@/utils/logo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/feedback/Alert';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const settings = useAppStore((s) => s.settings);
  const resetContext = useAuthStore((s) => s.resetContext);
  const clearResetContext = useAuthStore((s) => s.clearResetContext);
  const completeUserPasswordReset = useAuthStore(
    (s) => s.completeUserPasswordReset
  );
  const addToast = useUiStore((s) => s.addToast);
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<PrimaryPasswordOnlyFormValues>({
    resolver: createZodResolver(primaryPasswordOnlySchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  const handleBackToLogin = () => {
    clearResetContext();
    navigate(ROUTES.PUBLIC.LOGIN, { replace: true });
  };

  const onSubmit = async (values: PrimaryPasswordOnlyFormValues) => {
    if (!resetContext.token) return;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const result = await completeUserPasswordReset({
        token: resetContext.token,
        newPassword: values.password,
      });
      if (!result.success) {
        setSubmitError(result.errorMessage ?? 'ไม่สามารถตั้งรหัสผ่านใหม่ได้');
        return;
      }
      addToast(
        'success',
        'ตั้งรหัสผ่านใหม่สำเร็จ กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่'
      );
      navigate(ROUTES.PUBLIC.LOGIN, { replace: true });
    } finally {
      setIsSubmitting(false);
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
          ตั้งรหัสผ่านใหม่
        </h2>

        {!resetContext.valid ? (
          <div className="mt-4 space-y-4">
            <Alert variant="error">
              {resetContext.errorMessage ??
                'ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว'}
            </Alert>
            <Button
              type="button"
              onClick={handleBackToLogin}
              className="w-full py-2.5"
            >
              กลับไปหน้าเข้าสู่ระบบ
            </Button>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-600">
              กรุณากำหนดรหัสผ่านใหม่สำหรับบัญชีของคุณ
            </p>

            <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-900">
              <div className="font-medium">{resetContext.fullName}</div>
              <div className="text-xs text-blue-700">
                ชื่อผู้ใช้: {resetContext.username}
              </div>
            </div>

            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="mt-5 space-y-4"
            >
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  รหัสผ่านใหม่
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  {...form.register('password')}
                  placeholder="กรอกรหัสผ่านใหม่อย่างน้อย 8 ตัวอักษร"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {form.formState.errors.password && (
                  <p className="mt-1 text-xs text-rose-600">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  ยืนยันรหัสผ่านใหม่
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  {...form.register('confirmPassword')}
                  placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {form.formState.errors.confirmPassword && (
                  <p className="mt-1 text-xs text-rose-600">
                    {form.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>

              {submitError && <Alert variant="error">{submitError}</Alert>}

              <Button
                type="submit"
                isLoading={isSubmitting}
                loadingText="กำลังบันทึกรหัสผ่านใหม่..."
                className="w-full py-2.5"
              >
                บันทึกรหัสผ่านใหม่
              </Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}

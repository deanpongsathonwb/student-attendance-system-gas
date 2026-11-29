import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { useUiStore } from '@/stores/ui.store';
import {
  primaryPasswordOnlySchema,
  primarySetupSchema,
  type PrimaryPasswordOnlyFormValues,
  type PrimarySetupFormValues,
} from '@/validations/forms/schemas';
import { createZodResolver } from '@/utils/zodResolver';
import { getAppLogoSrc } from '@/utils/logo';
import { getDefaultRouteForRole } from '@/routes/guards/RouteGuards';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/feedback/Alert';

export function AccountSetupPage() {
  const navigate = useNavigate();
  const settings = useAppStore((s) => s.settings);
  const completePrimarySetup = useAuthStore((s) => s.completePrimarySetup);
  const passwordOnlyReset = useAuthStore((s) => s.passwordOnlyReset);
  const primaryUsername = useAuthStore((s) => s.primaryUsername);
  const primaryFullName = useAuthStore((s) => s.primaryFullName);
  const addToast = useUiStore((s) => s.addToast);
  const [setupError, setSetupError] = useState('');
  const [isSettingUp, setIsSettingUp] = useState(false);

  const fullForm = useForm<PrimarySetupFormValues>({
    resolver: createZodResolver(primarySetupSchema),
    defaultValues: {
      username: '',
      fullName: '',
      password: '',
      confirmPassword: '',
    },
  });

  const passwordOnlyForm = useForm<PrimaryPasswordOnlyFormValues>({
    resolver: createZodResolver(primaryPasswordOnlySchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  const submitSetup = async (payload: {
    username: string;
    fullName: string;
    password: string;
  }) => {
    setSetupError('');
    setIsSettingUp(true);
    try {
      const result = await completePrimarySetup(payload);
      if (!result.success) {
        setSetupError(result.errorMessage ?? UI.auth.setupError);
        return;
      }
      addToast('success', UI.auth.setupSuccess);
      const user = useAuthStore.getState().currentUser;
      if (user) {
        navigate(getDefaultRouteForRole(user.role), { replace: true });
      }
    } finally {
      setIsSettingUp(false);
    }
  };

  const onSubmitFull = async (values: PrimarySetupFormValues) => {
    await submitSetup({
      username: values.username.trim(),
      fullName: values.fullName.trim(),
      password: values.password,
    });
  };

  const onSubmitPasswordOnly = async (
    values: PrimaryPasswordOnlyFormValues
  ) => {
    await submitSetup({
      username: primaryUsername,
      fullName: primaryFullName,
      password: values.password,
    });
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
          {passwordOnlyReset
            ? UI.auth.setupPasswordOnlyTitle
            : UI.auth.setupTitle}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {passwordOnlyReset
            ? UI.auth.setupPasswordOnlySubtitle
            : UI.auth.setupSubtitle}
        </p>

        {passwordOnlyReset ? (
          <form
            onSubmit={passwordOnlyForm.handleSubmit(onSubmitPasswordOnly)}
            className="mt-5 space-y-4"
          >
            {primaryFullName && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  {primaryFullName}
                </p>
                <p className="mt-0.5 font-mono text-slate-500">
                  {primaryUsername}
                </p>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.auth.passwordLabel}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                {...passwordOnlyForm.register('password')}
                placeholder={UI.auth.passwordPlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {passwordOnlyForm.formState.errors.password && (
                <p className="mt-1 text-xs text-rose-600">
                  {passwordOnlyForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.auth.setupConfirmPasswordLabel}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                {...passwordOnlyForm.register('confirmPassword')}
                placeholder={UI.auth.setupConfirmPasswordPlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {passwordOnlyForm.formState.errors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-600">
                  {passwordOnlyForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            {setupError && <Alert variant="error">{setupError}</Alert>}

            <Button
              type="submit"
              isLoading={isSettingUp}
              loadingText={UI.auth.setupSubmitting}
              className="w-full py-2.5"
            >
              {UI.auth.setupSubmitButton}
            </Button>
          </form>
        ) : (
          <form
            onSubmit={fullForm.handleSubmit(onSubmitFull)}
            className="mt-5 space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.auth.usernameLabel}
              </label>
              <input
                type="text"
                autoComplete="username"
                {...fullForm.register('username')}
                placeholder={UI.auth.usernamePlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {fullForm.formState.errors.username && (
                <p className="mt-1 text-xs text-rose-600">
                  {fullForm.formState.errors.username.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.auth.setupFullNameLabel}
              </label>
              <input
                type="text"
                {...fullForm.register('fullName')}
                placeholder={UI.auth.setupFullNamePlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {fullForm.formState.errors.fullName && (
                <p className="mt-1 text-xs text-rose-600">
                  {fullForm.formState.errors.fullName.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.auth.passwordLabel}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                {...fullForm.register('password')}
                placeholder={UI.auth.passwordPlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {fullForm.formState.errors.password && (
                <p className="mt-1 text-xs text-rose-600">
                  {fullForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.auth.setupConfirmPasswordLabel}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                {...fullForm.register('confirmPassword')}
                placeholder={UI.auth.setupConfirmPasswordPlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {fullForm.formState.errors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-600">
                  {fullForm.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            {setupError && <Alert variant="error">{setupError}</Alert>}

            <Button
              type="submit"
              isLoading={isSettingUp}
              loadingText={UI.auth.setupSubmitting}
              className="w-full py-2.5"
            >
              {UI.auth.setupSubmitButton}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

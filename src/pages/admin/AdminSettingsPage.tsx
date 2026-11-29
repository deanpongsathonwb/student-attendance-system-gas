import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { RotateCcw, Save } from 'lucide-react';
import { ROUTES, UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { useUiStore } from '@/stores/ui.store';
import {
  settingsFormSchema,
  type SettingsFormValues,
} from '@/validations/forms/schemas';
import { createZodResolver } from '@/utils/zodResolver';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/dialogs/Modal';

const availableMimeTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export function AdminSettingsPage() {
  const navigate = useNavigate();
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const resetPrimarySetup = useAuthStore((s) => s.resetPrimarySetup);
  const addToast = useUiStore((s) => s.addToast);
  const [isSaving, setIsSaving] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SettingsFormValues>({
    resolver: createZodResolver(settingsFormSchema),
    defaultValues: settings,
  });

  useEffect(() => {
    reset(settings);
  }, [settings, reset]);

  const selectedTypes = watch('allowedEvidenceTypes') ?? [];
  const allowRetroactive = watch('allowRetroactiveEvidence');
  const singleUserFullAccess = Boolean(watch('singleUserFullAccess'));

  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      const res = await resetPrimarySetup();
      if (res.success) {
        addToast('info', UI.admin.settings.resetSuccess);
        setResetModalOpen(false);
        navigate(ROUTES.PUBLIC.SETUP, { replace: true });
      }
    } finally {
      setIsResetting(false);
    }
  };

  const toggleMimeType = (mime: string) => {
    const exists = selectedTypes.includes(mime);
    const next = exists
      ? selectedTypes.filter((item) => item !== mime)
      : [...selectedTypes, mime];
    setValue('allowedEvidenceTypes', next, { shouldValidate: true });
  };

  const onSubmit = async (values: SettingsFormValues) => {
    setIsSaving(true);
    try {
      await updateSettings(values);
      addToast('success', UI.admin.settings.saveSuccess);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <Card className="p-6">
        <h3 className="mb-4 text-base font-semibold text-slate-900">
          {UI.admin.settings.organizationSection}
        </h3>
        <div className="grid grid-cols-2 gap-5">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.settings.systemOwnerLabel}
            </label>
            <input
              type="text"
              {...register('systemOwner')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.systemOwner && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.systemOwner.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.settings.schoolNameLabel}
            </label>
            <input
              type="text"
              {...register('schoolName')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.schoolName && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.schoolName.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.settings.academicYearLabel}
            </label>
            <input
              type="text"
              {...register('academicYear')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.academicYear && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.academicYear.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.settings.semesterLabel}
            </label>
            <input
              type="text"
              {...register('semester')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.semester && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.semester.message}
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="mb-4 text-base font-semibold text-slate-900">
          {UI.admin.settings.attendanceSection}
        </h3>
        <div className="grid grid-cols-2 gap-5">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.settings.normalCheckInTimeLabel}
            </label>
            <input
              type="time"
              {...register('normalCheckInTime')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.normalCheckInTime && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.normalCheckInTime.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.settings.lateThresholdMinutesLabel}{' '}
              {UI.common.punctuation.openParen}
              {UI.common.units.minutes}
              {UI.common.punctuation.closeParen}
            </label>
            <input
              type="number"
              {...register('lateThresholdMinutes')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.lateThresholdMinutes && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.lateThresholdMinutes.message}
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="mb-4 text-base font-semibold text-slate-900">
          {UI.admin.settings.evidenceSection}
        </h3>
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-5">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.admin.settings.maxEvidenceSizeMbLabel}{' '}
                {UI.common.punctuation.openParen}
                {UI.common.units.megabytes}
                {UI.common.punctuation.closeParen}
              </label>
              <input
                type="number"
                {...register('maxEvidenceSizeMb')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.maxEvidenceSizeMb && (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.maxEvidenceSizeMb.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.admin.settings.allowRetroactiveEvidenceLabel}
              </label>
              <button
                type="button"
                onClick={() =>
                  setValue('allowRetroactiveEvidence', !allowRetroactive)
                }
                className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  allowRetroactive
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-slate-300 bg-slate-100 text-slate-600'
                }`}
              >
                {allowRetroactive
                  ? UI.admin.settings.enabled
                  : UI.admin.settings.disabled}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              {UI.admin.settings.allowedEvidenceTypesLabel}
            </label>
            <div className="flex flex-wrap gap-3">
              {availableMimeTypes.map((mime) => {
                const checked = selectedTypes.includes(mime);
                return (
                  <label
                    key={mime}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
                      checked
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMimeType(mime)}
                      className="rounded border-slate-300"
                    />
                    <span>{mime}</span>
                  </label>
                );
              })}
            </div>
            {errors.allowedEvidenceTypes && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.allowedEvidenceTypes.message}
              </p>
            )}
          </div>

          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {UI.admin.settings.singleUserFullAccessLabel}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {UI.admin.settings.singleUserFullAccessHint}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setValue('singleUserFullAccess', !singleUserFullAccess)
                }
                className={`shrink-0 rounded-lg border px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  singleUserFullAccess
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-slate-300 bg-slate-100 text-slate-600'
                }`}
              >
                {singleUserFullAccess
                  ? UI.admin.settings.enabled
                  : UI.admin.settings.disabled}
              </button>
            </div>
          </div>
        </div>
      </Card>

      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="danger"
          onClick={() => setResetModalOpen(true)}
        >
          <RotateCcw className="h-4 w-4" />
          {UI.admin.settings.resetButton}
        </Button>

        <Button
          type="submit"
          isLoading={isSaving}
          loadingText={UI.common.loading.saving}
        >
          <Save className="h-4 w-4" />
          {UI.common.actions.save}
        </Button>
      </div>

      <Modal
        isOpen={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title={UI.admin.settings.resetConfirmTitle}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            {UI.admin.settings.resetConfirmMessage}
          </p>
          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isResetting}
              onClick={() => setResetModalOpen(false)}
            >
              {UI.common.actions.cancel}
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={isResetting}
              loadingText={UI.admin.settings.resetting}
              onClick={handleConfirmReset}
            >
              {UI.common.actions.confirm}
            </Button>
          </div>
        </div>
      </Modal>
    </form>
  );
}

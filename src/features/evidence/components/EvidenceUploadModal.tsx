import { useEffect, useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { UploadCloud } from 'lucide-react';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useUiStore } from '@/stores/ui.store';
import {
  evidenceUploadSchema,
  type EvidenceUploadFormValues,
} from '@/validations/forms/schemas';
import { createZodResolver } from '@/utils/zodResolver';
import { formatCurrentDateIso, formatFileSize } from '@/utils/format';
import { compressImageDataUrl } from '@/utils/imageCompression';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/feedback/Alert';
import { Modal } from '@/components/dialogs/Modal';

interface EvidenceUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentId: string;
  classroomId: string;
  defaultDate?: string;
}

export function EvidenceUploadModal({
  isOpen,
  onClose,
  studentId,
  classroomId,
  defaultDate,
}: EvidenceUploadModalProps) {
  const settings = useAppStore((s) => s.settings);
  const submitEvidence = useAppStore((s) => s.submitEvidence);
  const addToast = useUiStore((s) => s.addToast);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileDataUrl, setFileDataUrl] = useState<string>('');
  const [fileError, setFileError] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EvidenceUploadFormValues>({
    resolver: createZodResolver(evidenceUploadSchema),
    defaultValues: {
      targetDate: defaultDate ?? formatCurrentDateIso(),
      type: 'medical',
      reason: '',
      notifyEmail: '',
    },
  });

  useEffect(() => {
    if (isOpen) {
      reset({
        targetDate: defaultDate ?? formatCurrentDateIso(),
        type: 'medical',
        reason: '',
        notifyEmail: '',
      });
      setSelectedFile(null);
      setFileDataUrl('');
      setFileError('');
    }
  }, [isOpen, defaultDate, reset]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setFileError('');
    if (!file) {
      setSelectedFile(null);
      setFileDataUrl('');
      return;
    }

    if (!settings.allowedEvidenceTypes.includes(file.type)) {
      setFileError(UI.student.uploadModal.invalidFileType);
      setSelectedFile(null);
      setFileDataUrl('');
      return;
    }

    const maxBytes = settings.maxEvidenceSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setFileError(UI.student.uploadModal.fileTooLarge);
      setSelectedFile(null);
      setFileDataUrl('');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedFile(file);
        setFileDataUrl(reader.result);
      } else {
        setFileError(UI.student.uploadModal.fileReadError);
      }
    };
    reader.onerror = () => {
      setFileError(UI.student.uploadModal.fileReadError);
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = async (values: EvidenceUploadFormValues) => {
    if (!selectedFile || !fileDataUrl) {
      setFileError(UI.validation.selectFile);
      return;
    }

    setIsUploading(true);
    setUploadProgress(25);
    try {
      const optimizedDataUrl = await compressImageDataUrl(
        fileDataUrl,
        selectedFile.type
      );
      setUploadProgress(65);

      await submitEvidence({
        studentId,
        classroomId,
        targetDate: values.targetDate,
        type: values.type,
        reason: values.reason,
        notifyEmail: values.notifyEmail?.trim() || undefined,
        fileName: selectedFile.name,
        fileMimeType: selectedFile.type,
        fileSizeBytes: selectedFile.size,
        fileDataUrl: optimizedDataUrl,
      });
      setUploadProgress(100);
      addToast('success', UI.student.uploadModal.uploadSuccess);
      onClose();
    } catch {
      setFileError(UI.student.uploadModal.fileReadError);
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={UI.student.uploadModal.title}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.student.uploadModal.targetDateLabel}
            </label>
            <input
              type="date"
              {...register('targetDate')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {errors.targetDate && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.targetDate.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.student.uploadModal.evidenceTypeLabel}
            </label>
            <select
              {...register('type')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="medical">{UI.evidenceType.medical}</option>
              <option value="leaveLetter">{UI.evidenceType.leaveLetter}</option>
              <option value="activity">{UI.evidenceType.activity}</option>
              <option value="other">{UI.evidenceType.other}</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            {UI.student.uploadModal.reasonLabel}
          </label>
          <textarea
            rows={3}
            {...register('reason')}
            placeholder={UI.student.uploadModal.reasonPlaceholder}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {errors.reason && (
            <p className="mt-1 text-xs text-rose-600">{errors.reason.message}</p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            {UI.student.uploadModal.notifyEmailLabel}
          </label>
          <input
            type="email"
            {...register('notifyEmail')}
            placeholder={UI.student.uploadModal.notifyEmailPlaceholder}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {errors.notifyEmail && (
            <p className="mt-1 text-xs text-rose-600">
              {errors.notifyEmail.message}
            </p>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            {UI.student.uploadModal.fileLabel}
          </label>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition-colors hover:border-blue-400 hover:bg-blue-50/40">
            <UploadCloud className="h-8 w-8 text-blue-600" />
            <span className="text-sm font-medium text-slate-700">
              {UI.student.uploadModal.fileDropHint}
            </span>
            <span className="text-xs text-slate-500">
              {UI.student.uploadModal.allowedTypesPrefix}{' '}
              {settings.allowedEvidenceTypes.join(
                `${UI.common.punctuation.comma} `
              )}{' '}
              {UI.common.punctuation.dash}{' '}
              {UI.student.uploadModal.maxSizePrefix} {settings.maxEvidenceSizeMb}{' '}
              {UI.common.units.megabytes}
            </span>
            <input
              type="file"
              accept={settings.allowedEvidenceTypes.join(',')}
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {selectedFile && (
            <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {UI.student.uploadModal.selectedFile} {selectedFile.name}{' '}
              {UI.common.punctuation.openParen}
              {formatFileSize(selectedFile.size)}
              {UI.common.punctuation.closeParen}
            </div>
          )}

          {fileError && (
            <Alert variant="error" className="mt-2">
              {fileError}
            </Alert>
          )}
        </div>

        {isUploading && (
          <div className="space-y-1.5" role="status" aria-busy="true">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>{UI.common.loading.uploading}</span>
              <span>
                {uploadProgress}
                {UI.common.units.percent}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={uploadProgress}
              className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
            >
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="secondary"
            disabled={isUploading}
            onClick={onClose}
          >
            {UI.common.actions.cancel}
          </Button>
          <Button
            type="submit"
            isLoading={isUploading}
            loadingText={UI.common.loading.uploading}
          >
            {UI.common.actions.upload}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

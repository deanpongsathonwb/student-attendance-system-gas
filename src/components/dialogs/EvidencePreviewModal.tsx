import { useEffect, useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { UI } from '@/constants';
import type { EvidenceRecord } from '@/types/common.types';
import { formatFileSize } from '@/utils/format';
import { resolveEvidencePreviewUrl } from '@/utils/images';
import { Button } from '@/components/ui/Button';
import { EvidenceStatusBadge } from '@/components/ui/StatusBadges';
import { Alert } from '@/components/feedback/Alert';
import { Modal } from './Modal';

interface EvidencePreviewModalProps {
  evidence: EvidenceRecord | null;
  studentName: string;
  classroomName: string;
  canReview?: boolean;
  onClose: () => void;
  onApprove?: (evidenceId: string, note: string) => Promise<void> | void;
  onReject?: (evidenceId: string, note: string) => Promise<void> | void;
}

export function EvidencePreviewModal({
  evidence,
  studentName,
  classroomName,
  canReview = false,
  onClose,
  onApprove,
  onReject,
}: EvidencePreviewModalProps) {
  const [reviewerNote, setReviewerNote] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isReviewing, setIsReviewing] = useState(false);

  useEffect(() => {
    setReviewerNote(evidence?.reviewerNote ?? '');
    setValidationError('');
  }, [evidence]);

  if (!evidence) return null;

  const previewUrl = resolveEvidencePreviewUrl(evidence);
  const isPdf = evidence.fileMimeType === 'application/pdf';

  const handleApprove = async () => {
    setValidationError('');
    setIsReviewing(true);
    try {
      await onApprove?.(evidence.id, reviewerNote.trim());
    } finally {
      setIsReviewing(false);
    }
  };

  const handleReject = async () => {
    if (!reviewerNote.trim()) {
      setValidationError(UI.teacher.evidences.rejectRequiresNote);
      return;
    }
    setValidationError('');
    setIsReviewing(true);
    try {
      await onReject?.(evidence.id, reviewerNote.trim());
    } finally {
      setIsReviewing(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(evidence)}
      onClose={onClose}
      title={UI.teacher.evidences.previewTitle}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">
              {UI.teacher.evidences.student}
            </p>
            <p className="mt-0.5 font-medium text-slate-900">
              {studentName} {UI.common.punctuation.openParen}
              {classroomName}
              {UI.common.punctuation.closeParen}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.common.labels.status}</p>
            <div className="mt-1">
              <EvidenceStatusBadge status={evidence.status} />
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-500">
              {UI.teacher.evidences.targetDate}
            </p>
            <p className="mt-0.5 font-medium text-slate-900">
              {evidence.targetDate}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{UI.teacher.evidences.type}</p>
            <p className="mt-0.5 font-medium text-slate-900">
              {UI.evidenceType[evidence.type]}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-xs text-slate-500">
              {UI.teacher.evidences.reason}
            </p>
            <p className="mt-0.5 text-slate-800">{evidence.reason}</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="mb-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">
                {evidence.fileName}
              </p>
              <p className="text-xs text-slate-500">
                {formatFileSize(evidence.fileSizeBytes)}
              </p>
            </div>
            {previewUrl && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {UI.teacher.evidences.openInNewTab}
              </a>
            )}
          </div>

          {previewUrl && !isPdf ? (
            <div className="flex max-h-80 justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
              <img
                src={previewUrl}
                alt={evidence.fileName}
                className="max-h-72 w-auto object-contain"
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white py-10 text-slate-500">
              <FileText className="h-10 w-10 text-blue-600" />
              <span className="text-sm font-medium">
                {UI.teacher.evidences.pdfPreviewLabel}
              </span>
            </div>
          )}
        </div>

        {canReview ? (
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.teacher.evidences.reviewerNote}
              </label>
              <textarea
                rows={2}
                value={reviewerNote}
                onChange={(e) => setReviewerNote(e.target.value)}
                placeholder={UI.teacher.evidences.reviewerNotePlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            {validationError && <Alert variant="error">{validationError}</Alert>}
            <div className="flex justify-end gap-2.5">
              <Button variant="secondary" disabled={isReviewing} onClick={onClose}>
                {UI.common.actions.close}
              </Button>
              <Button
                variant="danger"
                isLoading={isReviewing}
                loadingText={UI.common.loading.processingReview}
                onClick={handleReject}
              >
                {UI.common.actions.reject}
              </Button>
              <Button
                variant="success"
                isLoading={isReviewing}
                loadingText={UI.common.loading.processingReview}
                onClick={handleApprove}
              >
                {UI.common.actions.approve}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 border-t border-slate-200 pt-4">
            {evidence.reviewerNote && (
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <p className="text-xs font-medium text-slate-500">
                  {UI.teacher.evidences.reviewerNote}
                </p>
                <p className="mt-0.5 text-slate-800">{evidence.reviewerNote}</p>
              </div>
            )}
            <div className="flex justify-end">
              <Button variant="secondary" onClick={onClose}>
                {UI.common.actions.close}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

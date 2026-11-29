import { useState } from 'react';
import { Eye } from 'lucide-react';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { useUiStore } from '@/stores/ui.store';
import type { EvidenceRecord, EvidenceStatus } from '@/types/common.types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EvidenceStatusBadge } from '@/components/ui/StatusBadges';
import { EmptyState } from '@/components/feedback/EmptyState';
import { EvidencePreviewModal } from '@/components/dialogs/EvidencePreviewModal';

export function TeacherEvidencesPage() {
  const evidences = useAppStore((s) => s.evidences);
  const students = useAppStore((s) => s.students);
  const classrooms = useAppStore((s) => s.classrooms);
  const reviewEvidence = useAppStore((s) => s.reviewEvidence);
  const currentUser = useAuthStore((s) => s.currentUser);
  const addToast = useUiStore((s) => s.addToast);

  const [statusFilter, setStatusFilter] = useState<'all' | EvidenceStatus>('all');
  const [classroomFilter, setClassroomFilter] = useState<string>('all');
  const [selectedEvidence, setSelectedEvidence] =
    useState<EvidenceRecord | null>(null);

  const filtered = evidences.filter((evd) => {
    if (statusFilter !== 'all' && evd.status !== statusFilter) return false;
    if (classroomFilter !== 'all' && evd.classroomId !== classroomFilter)
      return false;
    return true;
  });

  const getStudentName = (studentId: string) =>
    students.find((s) => s.id === studentId)?.fullName ?? UI.common.labels.noNote;

  const getClassroomName = (classroomId: string) =>
    classrooms.find((c) => c.id === classroomId)?.name ?? UI.common.labels.noNote;

  const handleApprove = async (evidenceId: string, note: string) => {
    if (!currentUser) return;
    await reviewEvidence(evidenceId, 'approved', note, currentUser.id);
    addToast('success', UI.teacher.evidences.approveSuccess);
    setSelectedEvidence(null);
  };

  const handleReject = async (evidenceId: string, note: string) => {
    if (!currentUser) return;
    await reviewEvidence(evidenceId, 'rejected', note, currentUser.id);
    addToast('info', UI.teacher.evidences.rejectSuccess);
    setSelectedEvidence(null);
  };

  return (
    <div className="space-y-6">
      <Card className="flex items-end gap-4 p-5">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600">
            {UI.teacher.evidences.filterStatus}
          </label>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | EvidenceStatus)
            }
            className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">{UI.common.labels.allStatuses}</option>
            <option value="pending">{UI.evidenceStatus.pending}</option>
            <option value="approved">{UI.evidenceStatus.approved}</option>
            <option value="rejected">{UI.evidenceStatus.rejected}</option>
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600">
            {UI.common.labels.classroom}
          </label>
          <select
            value={classroomFilter}
            onChange={(e) => setClassroomFilter(e.target.value)}
            className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">{UI.common.labels.allClassrooms}</option>
            {classrooms.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3.5">{UI.teacher.evidences.student}</th>
                <th className="px-4 py-3.5">{UI.common.labels.classroom}</th>
                <th className="px-4 py-3.5">
                  {UI.teacher.evidences.targetDate}
                </th>
                <th className="px-4 py-3.5">{UI.teacher.evidences.type}</th>
                <th className="px-4 py-3.5">{UI.teacher.evidences.reason}</th>
                <th className="px-4 py-3.5">{UI.common.labels.status}</th>
                <th className="px-6 py-3.5 text-right">
                  {UI.teacher.evidences.file}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((evd) => (
                <tr key={evd.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5 font-medium text-slate-900">
                    {getStudentName(evd.studentId)}
                  </td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {getClassroomName(evd.classroomId)}
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">
                    {evd.targetDate}
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">
                    {UI.evidenceType[evd.type]}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3.5 text-slate-600">
                    {evd.reason}
                  </td>
                  <td className="px-4 py-3.5">
                    <EvidenceStatusBadge status={evd.status} />
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedEvidence(evd)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {UI.common.actions.preview}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <EvidencePreviewModal
        evidence={selectedEvidence}
        studentName={
          selectedEvidence ? getStudentName(selectedEvidence.studentId) : ''
        }
        classroomName={
          selectedEvidence ? getClassroomName(selectedEvidence.classroomId) : ''
        }
        canReview={selectedEvidence?.status === 'pending'}
        onClose={() => setSelectedEvidence(null)}
        onApprove={handleApprove}
        onReject={handleReject}
      />
    </div>
  );
}

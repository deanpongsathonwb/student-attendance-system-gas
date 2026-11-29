import { useState } from 'react';
import { Eye } from 'lucide-react';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import type { EvidenceRecord } from '@/types/common.types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EvidenceStatusBadge } from '@/components/ui/StatusBadges';
import { EmptyState } from '@/components/feedback/EmptyState';
import { EvidencePreviewModal } from '@/components/dialogs/EvidencePreviewModal';

export function StudentEvidencesPage() {
  const currentUser = useAuthStore((s) => s.currentUser);
  const students = useAppStore((s) => s.students);
  const classrooms = useAppStore((s) => s.classrooms);
  const evidences = useAppStore((s) => s.evidences);

  const student =
    students.find((s) => s.id === currentUser?.studentId) ?? students[0];
  const classroom = classrooms.find((c) => c.id === student?.classroomId);

  const myEvidences = evidences.filter((e) => e.studentId === student?.id);
  const [selectedEvidence, setSelectedEvidence] =
    useState<EvidenceRecord | null>(null);

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        {myEvidences.length === 0 ? (
          <div className="p-6">
            <EmptyState />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3.5">
                  {UI.student.myEvidences.targetDate}
                </th>
                <th className="px-4 py-3.5">
                  {UI.student.myEvidences.evidenceType}
                </th>
                <th className="px-4 py-3.5">{UI.student.myEvidences.reason}</th>
                <th className="px-4 py-3.5">
                  {UI.student.myEvidences.fileName}
                </th>
                <th className="px-4 py-3.5">{UI.student.myEvidences.status}</th>
                <th className="px-4 py-3.5">
                  {UI.student.myEvidences.reviewerNote}
                </th>
                <th className="px-6 py-3.5 text-right">
                  {UI.common.actions.preview}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {myEvidences.map((evd) => (
                <tr key={evd.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5 font-medium text-slate-900">
                    {evd.targetDate}
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">
                    {UI.evidenceType[evd.type]}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3.5 text-slate-600">
                    {evd.reason}
                  </td>
                  <td className="max-w-40 truncate px-4 py-3.5 text-xs text-slate-500">
                    {evd.fileName}
                  </td>
                  <td className="px-4 py-3.5">
                    <EvidenceStatusBadge status={evd.status} />
                  </td>
                  <td className="max-w-xs truncate px-4 py-3.5 text-slate-600">
                    {evd.reviewerNote || UI.common.labels.noNote}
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
        studentName={student?.fullName ?? UI.common.labels.noNote}
        classroomName={classroom?.name ?? UI.common.labels.noNote}
        canReview={false}
        onClose={() => setSelectedEvidence(null)}
      />
    </div>
  );
}

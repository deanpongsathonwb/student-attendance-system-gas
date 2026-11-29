import { useState } from 'react';
import { Upload } from 'lucide-react';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { formatCurrentDateIso, formatTimeDisplay } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { AttendanceStatusBadge } from '@/components/ui/StatusBadges';
import { Alert } from '@/components/feedback/Alert';
import { EmptyState } from '@/components/feedback/EmptyState';
import { EvidenceUploadModal } from '@/features/evidence/components/EvidenceUploadModal';

export function StudentHistoryPage() {
  const currentUser = useAuthStore((s) => s.currentUser);
  const students = useAppStore((s) => s.students);
  const attendanceRecords = useAppStore((s) => s.attendanceRecords);
  const evidences = useAppStore((s) => s.evidences);
  const settings = useAppStore((s) => s.settings);

  const student =
    students.find((s) => s.id === currentUser?.studentId) ?? students[0];

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(
    formatCurrentDateIso()
  );

  const myRecords = attendanceRecords
    .filter((r) => r.studentId === student?.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const todayIso = formatCurrentDateIso();

  const handleOpenUpload = (targetDate: string) => {
    setSelectedDate(targetDate);
    setUploadModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        {!settings.allowRetroactiveEvidence ? (
          <Alert variant="info" className="max-w-xl">
            {UI.student.history.uploadDisabled}
          </Alert>
        ) : (
          <div />
        )}

        <Button onClick={() => handleOpenUpload(todayIso)}>
          <Upload className="h-4 w-4" />
          {UI.student.history.submitNewEvidence}
        </Button>
      </div>

      <Card className="overflow-hidden">
        {myRecords.length === 0 ? (
          <div className="p-6">
            <EmptyState />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3.5">{UI.student.history.recordDate}</th>
                <th className="px-4 py-3.5">
                  {UI.student.history.recordedTime}
                </th>
                <th className="px-4 py-3.5">{UI.student.history.statusLabel}</th>
                <th className="px-4 py-3.5">{UI.common.labels.note}</th>
                <th className="px-6 py-3.5 text-right">
                  {UI.student.history.evidenceLabel}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {myRecords.map((rec) => {
                const hasEvidence = evidences.some(
                  (e) =>
                    e.studentId === student?.id && e.targetDate === rec.date
                );
                const canUploadForRow =
                  settings.allowRetroactiveEvidence || rec.date === todayIso;
                return (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-medium text-slate-900">
                      {rec.date}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {formatTimeDisplay(rec.time)}
                    </td>
                    <td className="px-4 py-3.5">
                      <AttendanceStatusBadge status={rec.status} />
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {rec.note || UI.common.labels.noNote}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {hasEvidence ? (
                        <span className="text-xs font-medium text-emerald-700">
                          {UI.student.history.submitted}
                        </span>
                      ) : canUploadForRow ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleOpenUpload(rec.date)}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {UI.student.history.uploadForDate}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {UI.student.history.notSubmitted}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {student && (
        <EvidenceUploadModal
          isOpen={uploadModalOpen}
          onClose={() => setUploadModalOpen(false)}
          studentId={student.id}
          classroomId={student.classroomId}
          defaultDate={selectedDate}
        />
      )}
    </div>
  );
}

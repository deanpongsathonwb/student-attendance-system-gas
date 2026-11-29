import { useEffect, useState } from 'react';
import { CheckCheck, Paperclip, Save } from 'lucide-react';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { useUiStore } from '@/stores/ui.store';
import type { AttendanceStatus } from '@/types/common.types';
import { formatCurrentDateIso } from '@/utils/format';
import { resolveAvatarUrl } from '@/utils/images';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/feedback/EmptyState';
import { EvidenceUploadModal } from '@/features/evidence/components/EvidenceUploadModal';

interface RowDraft {
  studentId: string;
  status: AttendanceStatus;
  time: string;
  note: string;
}

const statusOptions: AttendanceStatus[] = ['present', 'late', 'absent', 'leave'];

export function TeacherCheckInPage() {
  const classrooms = useAppStore((s) => s.classrooms);
  const students = useAppStore((s) => s.students);
  const attendanceRecords = useAppStore((s) => s.attendanceRecords);
  const evidences = useAppStore((s) => s.evidences);
  const settings = useAppStore((s) => s.settings);
  const saveClassroomAttendance = useAppStore((s) => s.saveClassroomAttendance);
  const currentUser = useAuthStore((s) => s.currentUser);
  const addToast = useUiStore((s) => s.addToast);

  const [selectedClassroomId, setSelectedClassroomId] = useState(
    classrooms[0]?.id ?? ''
  );
  const [selectedDate, setSelectedDate] = useState(formatCurrentDateIso());
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<{
    studentId: string;
    classroomId: string;
  } | null>(null);

  const classStudents = students.filter(
    (s) => s.classroomId === selectedClassroomId
  );

  useEffect(() => {
    const initialDrafts: Record<string, RowDraft> = {};
    for (const std of classStudents) {
      const existing = attendanceRecords.find(
        (r) =>
          r.studentId === std.id &&
          r.classroomId === selectedClassroomId &&
          r.date === selectedDate
      );
      initialDrafts[std.id] = {
        studentId: std.id,
        status: existing?.status ?? 'present',
        time: existing?.time ?? settings.normalCheckInTime,
        note: existing?.note ?? '',
      };
    }
    setDrafts(initialDrafts);
  }, [
    selectedClassroomId,
    selectedDate,
    attendanceRecords,
    students,
    settings.normalCheckInTime,
  ]);

  const updateRow = (studentId: string, patch: Partial<RowDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        ...patch,
      },
    }));
  };

  const handleMarkAllPresent = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        next[key] = {
          ...next[key],
          status: 'present',
          time: settings.normalCheckInTime,
        };
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!selectedClassroomId || !currentUser) return;
    setIsSaving(true);
    try {
      const entries = classStudents.map((std) => {
        const row = drafts[std.id];
        return {
          studentId: std.id,
          status: row?.status ?? 'present',
          time: row?.time ?? settings.normalCheckInTime,
          note: row?.note ?? '',
        };
      });
      await saveClassroomAttendance(
        selectedClassroomId,
        selectedDate,
        entries,
        currentUser.id
      );
      addToast('success', UI.teacher.checkIn.saveSuccess);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="flex items-end justify-between gap-4 p-5">
        <div className="flex items-end gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              {UI.teacher.checkIn.selectClassroom}
            </label>
            <select
              value={selectedClassroomId}
              onChange={(e) => setSelectedClassroomId(e.target.value)}
              className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {classrooms.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              {UI.teacher.checkIn.selectDate}
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={handleMarkAllPresent}>
            <CheckCheck className="h-4 w-4" />
            {UI.common.actions.markAllPresent}
          </Button>
          <Button
            onClick={handleSave}
            isLoading={isSaving}
            loadingText={UI.common.loading.savingAttendance}
          >
            <Save className="h-4 w-4" />
            {UI.common.actions.save}
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {classStudents.length === 0 ? (
          <div className="p-6">
            <EmptyState />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3.5">{UI.teacher.checkIn.studentCode}</th>
                <th className="px-4 py-3.5">{UI.teacher.checkIn.studentName}</th>
                <th className="px-4 py-3.5">
                  {UI.teacher.checkIn.checkInStatus}
                </th>
                <th className="px-4 py-3.5">{UI.common.labels.time}</th>
                <th className="px-4 py-3.5">{UI.common.labels.note}</th>
                <th className="px-6 py-3.5 text-right">
                  {UI.teacher.checkIn.evidenceColumn}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {classStudents.map((student) => {
                const row = drafts[student.id];
                const hasEvidence = evidences.some(
                  (e) =>
                    e.studentId === student.id && e.targetDate === selectedDate
                );
                return (
                  <tr key={student.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-600">
                      {student.studentCode}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveAvatarUrl(student.avatarKey)}
                          alt={student.fullName}
                          className="h-8 w-8 rounded-full object-cover"
                        />
                        <span className="font-medium text-slate-900">
                          {student.fullName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        {statusOptions.map((st) => {
                          const active = row?.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                updateRow(student.id, { status: st })
                              }
                              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                active
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {UI.attendanceStatus[st]}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <input
                        type="time"
                        value={row?.time ?? settings.normalCheckInTime}
                        onChange={(e) =>
                          updateRow(student.id, { time: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-800"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <input
                        type="text"
                        value={row?.note ?? ''}
                        onChange={(e) =>
                          updateRow(student.id, { note: e.target.value })
                        }
                        className="w-full min-w-44 rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-800"
                      />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Button
                        size="sm"
                        variant={hasEvidence ? 'secondary' : 'ghost'}
                        onClick={() =>
                          setUploadTarget({
                            studentId: student.id,
                            classroomId: student.classroomId,
                          })
                        }
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        {UI.teacher.checkIn.attachEvidence}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {uploadTarget && (
        <EvidenceUploadModal
          isOpen={Boolean(uploadTarget)}
          onClose={() => setUploadTarget(null)}
          studentId={uploadTarget.studentId}
          classroomId={uploadTarget.classroomId}
          defaultDate={selectedDate}
        />
      )}
    </div>
  );
}

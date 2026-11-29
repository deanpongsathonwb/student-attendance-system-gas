import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { formatPercent } from '@/utils/format';
import { resolveAvatarUrl } from '@/utils/images';
import { Card } from '@/components/ui/Card';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';

export function StudentOverviewPage() {
  const currentUser = useAuthStore((s) => s.currentUser);
  const students = useAppStore((s) => s.students);
  const classrooms = useAppStore((s) => s.classrooms);
  const attendanceRecords = useAppStore((s) => s.attendanceRecords);
  const evidences = useAppStore((s) => s.evidences);

  const student =
    students.find((s) => s.id === currentUser?.studentId) ?? students[0];
  const classroom = classrooms.find((c) => c.id === student?.classroomId);

  const myRecords = attendanceRecords.filter((r) => r.studentId === student?.id);
  const presentDays = myRecords.filter((r) => r.status === 'present').length;
  const lateDays = myRecords.filter((r) => r.status === 'late').length;
  const absentDays = myRecords.filter((r) => r.status === 'absent').length;
  const leaveDays = myRecords.filter((r) => r.status === 'leave').length;
  const totalDays = myRecords.length;
  const rate = totalDays > 0 ? ((presentDays + lateDays) / totalDays) * 100 : 0;

  const pendingEvidenceCount = evidences.filter(
    (e) => e.studentId === student?.id && e.status === 'pending'
  ).length;

  const stats: {
    label: string;
    value: string;
    icon: AppIconName;
    colorClass: string;
  }[] = [
    {
      label: UI.student.overview.attendanceRate,
      value: formatPercent(rate),
      icon: 'overview',
      colorClass: 'bg-blue-50 text-blue-600',
    },
    {
      label: UI.student.overview.presentDays,
      value: `${presentDays} ${UI.common.units.days}`,
      icon: 'userCheck',
      colorClass: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: UI.student.overview.lateDays,
      value: `${lateDays} ${UI.common.units.days}`,
      icon: 'clock',
      colorClass: 'bg-amber-50 text-amber-600',
    },
    {
      label: UI.student.overview.absentDays,
      value: `${absentDays} ${UI.common.units.days}`,
      icon: 'userX',
      colorClass: 'bg-rose-50 text-rose-600',
    },
    {
      label: UI.student.overview.pendingEvidenceCount,
      value: `${pendingEvidenceCount} ${UI.common.units.items}`,
      icon: 'fileCheck',
      colorClass: 'bg-indigo-50 text-indigo-600',
    },
  ];

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h3 className="mb-4 text-base font-semibold text-slate-900">
          {UI.student.overview.studentInfo}
        </h3>
        <div className="flex items-center gap-5">
          <img
            src={resolveAvatarUrl(student?.avatarKey ?? 'student_01')}
            alt={student?.fullName ?? ''}
            className="h-16 w-16 rounded-full border border-slate-200 object-cover"
          />
          <div className="grid flex-1 grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">
                {UI.teacher.checkIn.studentName}
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {student?.fullName ?? UI.common.labels.noNote}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {UI.student.overview.studentCodeLabel}
              </p>
              <p className="mt-1 font-mono font-medium text-slate-800">
                {student?.studentCode ?? UI.common.labels.noNote}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {UI.student.overview.classroomLabel}
              </p>
              <p className="mt-1 font-medium text-slate-800">
                {classroom?.name ?? UI.common.labels.noNote}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {UI.student.overview.advisorLabel}
              </p>
              <p className="mt-1 font-medium text-slate-800">
                {classroom?.advisorName ?? UI.common.labels.noNote}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-5 gap-4">
        {stats.map((item) => (
          <Card key={item.label} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-500">
                  {item.label}
                </p>
                <p className="mt-1.5 text-xl font-bold text-slate-900">
                  {item.value}
                </p>
              </div>
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.colorClass}`}
              >
                <AppIcon name={item.icon} className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-6">
        <div className="grid grid-cols-2 gap-6 text-sm">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-5 py-4">
            <span className="font-medium text-slate-700">
              {UI.student.overview.totalDays}
            </span>
            <span className="text-lg font-bold text-slate-900">
              {totalDays} {UI.common.units.days}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-5 py-4">
            <span className="font-medium text-slate-700">
              {UI.student.overview.leaveDays}
            </span>
            <span className="text-lg font-bold text-blue-700">
              {leaveDays} {UI.common.units.days}
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
}

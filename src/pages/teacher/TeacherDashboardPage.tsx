import { Link } from 'react-router';
import { ROUTES, UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { formatCurrentDateIso, formatPercent } from '@/utils/format';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EvidenceStatusBadge } from '@/components/ui/StatusBadges';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';

export function TeacherDashboardPage() {
  const students = useAppStore((s) => s.students);
  const classrooms = useAppStore((s) => s.classrooms);
  const attendanceRecords = useAppStore((s) => s.attendanceRecords);
  const evidences = useAppStore((s) => s.evidences);

  const todayIso = formatCurrentDateIso();
  const todayRecords = attendanceRecords.filter((r) => r.date === todayIso);

  const presentCount = todayRecords.filter((r) => r.status === 'present').length;
  const lateCount = todayRecords.filter((r) => r.status === 'late').length;
  const absentOrLeaveCount = todayRecords.filter(
    (r) => r.status === 'absent' || r.status === 'leave'
  ).length;
  const pendingEvidences = evidences.filter((e) => e.status === 'pending');

  const classroomStats = classrooms.map((cls) => {
    const classStudents = students.filter((s) => s.classroomId === cls.id);
    const classToday = todayRecords.filter((r) => r.classroomId === cls.id);
    const present = classToday.filter((r) => r.status === 'present').length;
    const late = classToday.filter((r) => r.status === 'late').length;
    const absentOrLeave = classToday.filter(
      (r) => r.status === 'absent' || r.status === 'leave'
    ).length;
    const rate =
      classStudents.length > 0
        ? ((present + late) / classStudents.length) * 100
        : 0;
    return {
      classroom: cls,
      total: classStudents.length,
      present,
      late,
      absentOrLeave,
      rate,
    };
  });

  const statCards: {
    label: string;
    value: string;
    icon: AppIconName;
    colorClass: string;
  }[] = [
    {
      label: UI.teacher.dashboard.totalStudents,
      value: `${students.length} ${UI.common.units.people}`,
      icon: 'users',
      colorClass: 'bg-blue-50 text-blue-600',
    },
    {
      label: UI.teacher.dashboard.presentToday,
      value: `${presentCount} ${UI.common.units.people}`,
      icon: 'userCheck',
      colorClass: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: UI.teacher.dashboard.lateToday,
      value: `${lateCount} ${UI.common.units.people}`,
      icon: 'clock',
      colorClass: 'bg-amber-50 text-amber-600',
    },
    {
      label: UI.teacher.dashboard.absentOrLeaveToday,
      value: `${absentOrLeaveCount} ${UI.common.units.people}`,
      icon: 'userX',
      colorClass: 'bg-rose-50 text-rose-600',
    },
    {
      label: UI.teacher.dashboard.pendingEvidences,
      value: `${pendingEvidences.length} ${UI.common.units.items}`,
      icon: 'fileWarning',
      colorClass: 'bg-indigo-50 text-indigo-600',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-5 gap-4">
        {statCards.map((item) => (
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

      <div className="grid grid-cols-12 gap-6">
        <Card className="col-span-7 overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-semibold text-slate-900">
              {UI.teacher.dashboard.classroomSummary}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">{UI.common.labels.classroom}</th>
                  <th className="px-4 py-3 text-right">
                    {UI.teacher.reports.presentCount}
                  </th>
                  <th className="px-4 py-3 text-right">
                    {UI.teacher.reports.lateCount}
                  </th>
                  <th className="px-4 py-3 text-right">
                    {UI.teacher.dashboard.absentOrLeaveToday}
                  </th>
                  <th className="px-6 py-3 text-right">
                    {UI.teacher.dashboard.attendanceRate}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {classroomStats.map((row) => (
                  <tr key={row.classroom.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3.5 font-medium text-slate-900">
                      {row.classroom.name}
                    </td>
                    <td className="px-4 py-3.5 text-right text-emerald-700">
                      {row.present}
                    </td>
                    <td className="px-4 py-3.5 text-right text-amber-700">
                      {row.late}
                    </td>
                    <td className="px-4 py-3.5 text-right text-rose-700">
                      {row.absentOrLeave}
                    </td>
                    <td className="px-6 py-3.5 text-right font-semibold text-slate-900">
                      {formatPercent(row.rate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-semibold text-slate-900">
              {UI.teacher.dashboard.recentEvidences}
            </h3>
            <Link to={ROUTES.TEACHER.EVIDENCES}>
              <Button size="sm" variant="secondary">
                {UI.teacher.dashboard.goToEvidences}
              </Button>
            </Link>
          </div>
          <div className="flex-1 divide-y divide-slate-200 p-4">
            {evidences.length === 0 ? (
              <EmptyState />
            ) : (
              evidences.slice(0, 5).map((evd) => {
                const student = students.find((s) => s.id === evd.studentId);
                return (
                  <div
                    key={evd.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {student?.fullName ?? UI.common.labels.noNote}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {UI.evidenceType[evd.type]} {UI.common.punctuation.dash}{' '}
                        {evd.targetDate}
                      </p>
                    </div>
                    <EvidenceStatusBadge status={evd.status} />
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

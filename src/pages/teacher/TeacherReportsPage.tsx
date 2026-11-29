import { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useUiStore } from '@/stores/ui.store';
import { callGas, isGasEnvironment } from '@/services/gasBridge';
import { formatCurrentDateIso, formatPercent } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/feedback/EmptyState';

export function TeacherReportsPage() {
  const classrooms = useAppStore((s) => s.classrooms);
  const students = useAppStore((s) => s.students);
  const attendanceRecords = useAppStore((s) => s.attendanceRecords);
  const evidences = useAppStore((s) => s.evidences);
  const syncFromServer = useAppStore((s) => s.syncFromServer);
  const addToast = useUiStore((s) => s.addToast);

  const [classroomId, setClassroomId] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [isSyncingReport, setIsSyncingReport] = useState(false);

  const filteredStudents =
    classroomId === 'all'
      ? students
      : students.filter((s) => s.classroomId === classroomId);

  const filteredAttendance = attendanceRecords.filter((r) => {
    if (startDate && r.date < startDate) return false;
    if (endDate && r.date > endDate) return false;
    return true;
  });

  const rows = filteredStudents.map((student) => {
    const records = filteredAttendance.filter((r) => r.studentId === student.id);
    const present = records.filter((r) => r.status === 'present').length;
    const late = records.filter((r) => r.status === 'late').length;
    const absent = records.filter((r) => r.status === 'absent').length;
    const leave = records.filter((r) => r.status === 'leave').length;
    const total = records.length;
    const rate = total > 0 ? ((present + late) / total) * 100 : 0;
    const cls = classrooms.find((c) => c.id === student.classroomId);

    return {
      student,
      classroomName: cls?.name ?? UI.common.labels.noNote,
      present,
      late,
      absent,
      leave,
      total,
      rate,
    };
  });

  const totalPresent = rows.reduce((acc, r) => acc + r.present, 0);
  const totalLate = rows.reduce((acc, r) => acc + r.late, 0);
  const totalRecorded = rows.reduce((acc, r) => acc + r.total, 0);
  const overallRate =
    totalRecorded > 0 ? ((totalPresent + totalLate) / totalRecorded) * 100 : 0;

  const filteredEvidences = evidences.filter((e) => {
    if (classroomId !== 'all' && e.classroomId !== classroomId) return false;
    if (startDate && e.targetDate < startDate) return false;
    if (endDate && e.targetDate > endDate) return false;
    return true;
  });

  const evidenceByClassroom = (
    classroomId === 'all'
      ? classrooms
      : classrooms.filter((c) => c.id === classroomId)
  ).map((cls) => {
    const clsEvd = filteredEvidences.filter((e) => e.classroomId === cls.id);
    const pending = clsEvd.filter((e) => e.status === 'pending').length;
    const approved = clsEvd.filter((e) => e.status === 'approved').length;
    const rejected = clsEvd.filter((e) => e.status === 'rejected').length;
    const total = clsEvd.length;
    const approvalRate = total > 0 ? (approved / total) * 100 : 0;
    return {
      classroom: cls,
      pending,
      approved,
      rejected,
      total,
      approvalRate,
    };
  });

  const handleSyncReporting = async () => {
    setIsSyncingReport(true);
    try {
      if (isGasEnvironment()) {
        await callGas((r) => r.triggerReportingSync());
      }
      await syncFromServer();
      addToast('success', UI.teacher.reports.syncSuccess);
    } finally {
      setIsSyncingReport(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      UI.teacher.checkIn.studentCode,
      UI.teacher.checkIn.studentName,
      UI.common.labels.classroom,
      UI.teacher.reports.presentCount,
      UI.teacher.reports.lateCount,
      UI.teacher.reports.absentCount,
      UI.teacher.reports.leaveCount,
      UI.teacher.reports.totalRecordedDays,
      UI.teacher.reports.attendancePercent,
    ];

    const escapeCsv = (val: string | number) => {
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const lines = [
      headers.map(escapeCsv).join(','),
      ...rows.map((r) =>
        [
          r.student.studentCode,
          r.student.fullName,
          r.classroomName,
          r.present,
          r.late,
          r.absent,
          r.leave,
          r.total,
          formatPercent(r.rate),
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance_report_${formatCurrentDateIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('success', UI.teacher.reports.exportSuccess);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {UI.teacher.reports.overallAttendanceRate}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-blue-700">
            {formatPercent(overallRate)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {UI.teacher.reports.totalRecordedDays}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {totalRecorded} {UI.common.units.items}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {UI.teacher.reports.totalEvidences}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {filteredEvidences.length} {UI.common.units.items}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {UI.teacher.reports.pendingCount}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-amber-600">
            {filteredEvidences.filter((e) => e.status === 'pending').length}{' '}
            {UI.common.units.items}
          </p>
        </Card>
      </div>

      <Card className="flex items-end justify-between gap-4 p-5">
        <div className="flex items-end gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              {UI.common.labels.classroom}
            </label>
            <select
              value={classroomId}
              onChange={(e) => setClassroomId(e.target.value)}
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

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              {UI.teacher.reports.startDate}
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              {UI.teacher.reports.endDate}
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            isLoading={isSyncingReport}
            loadingText={UI.teacher.reports.syncingReporting}
            onClick={handleSyncReporting}
          >
            <RefreshCw className="h-4 w-4" />
            {UI.teacher.reports.syncReporting}
          </Button>
          <Button onClick={handleExportCsv} disabled={rows.length === 0}>
            <Download className="h-4 w-4" />
            {UI.teacher.reports.exportExcel}
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-base font-semibold text-slate-900">
            {UI.teacher.reports.summaryByStudent}
          </h3>
        </div>
        {rows.length === 0 ? (
          <div className="p-6">
            <EmptyState />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3.5">{UI.teacher.checkIn.studentCode}</th>
                <th className="px-4 py-3.5">{UI.teacher.checkIn.studentName}</th>
                <th className="px-4 py-3.5">{UI.common.labels.classroom}</th>
                <th className="px-4 py-3.5 text-right">
                  {UI.teacher.reports.presentCount}
                </th>
                <th className="px-4 py-3.5 text-right">
                  {UI.teacher.reports.lateCount}
                </th>
                <th className="px-4 py-3.5 text-right">
                  {UI.teacher.reports.absentCount}
                </th>
                <th className="px-4 py-3.5 text-right">
                  {UI.teacher.reports.leaveCount}
                </th>
                <th className="px-4 py-3.5 text-right">
                  {UI.teacher.reports.totalRecordedDays}
                </th>
                <th className="px-6 py-3.5 text-right">
                  {UI.teacher.reports.attendancePercent}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row) => (
                <tr key={row.student.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5 font-mono text-xs text-slate-600">
                    {row.student.studentCode}
                  </td>
                  <td className="px-4 py-3.5 font-medium text-slate-900">
                    {row.student.fullName}
                  </td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {row.classroomName}
                  </td>
                  <td className="px-4 py-3.5 text-right text-emerald-700">
                    {row.present}
                  </td>
                  <td className="px-4 py-3.5 text-right text-amber-700">
                    {row.late}
                  </td>
                  <td className="px-4 py-3.5 text-right text-rose-700">
                    {row.absent}
                  </td>
                  <td className="px-4 py-3.5 text-right text-blue-700">
                    {row.leave}
                  </td>
                  <td className="px-4 py-3.5 text-right text-slate-700">
                    {row.total}
                  </td>
                  <td className="px-6 py-3.5 text-right font-semibold text-slate-900">
                    {formatPercent(row.rate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-base font-semibold text-slate-900">
            {UI.teacher.reports.evidenceAnalyticsTitle}
          </h3>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
            <tr>
              <th className="px-6 py-3.5">{UI.common.labels.classroom}</th>
              <th className="px-4 py-3.5 text-right">
                {UI.teacher.reports.pendingCount}
              </th>
              <th className="px-4 py-3.5 text-right">
                {UI.teacher.reports.approvedCount}
              </th>
              <th className="px-4 py-3.5 text-right">
                {UI.teacher.reports.rejectedCount}
              </th>
              <th className="px-4 py-3.5 text-right">
                {UI.teacher.reports.totalEvidences}
              </th>
              <th className="px-6 py-3.5 text-right">
                {UI.teacher.reports.approvalRate}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {evidenceByClassroom.map((item) => (
              <tr key={item.classroom.id} className="hover:bg-slate-50/70">
                <td className="px-6 py-3.5 font-medium text-slate-900">
                  {item.classroom.name}
                </td>
                <td className="px-4 py-3.5 text-right text-amber-700">
                  {item.pending}
                </td>
                <td className="px-4 py-3.5 text-right text-emerald-700">
                  {item.approved}
                </td>
                <td className="px-4 py-3.5 text-right text-rose-700">
                  {item.rejected}
                </td>
                <td className="px-4 py-3.5 text-right text-slate-700">
                  {item.total}
                </td>
                <td className="px-6 py-3.5 text-right font-semibold text-slate-900">
                  {formatPercent(item.approvalRate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

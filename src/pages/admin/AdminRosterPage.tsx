import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useUiStore } from '@/stores/ui.store';
import {
  classroomFormSchema,
  studentFormSchema,
  type ClassroomFormValues,
  type StudentFormValues,
} from '@/validations/forms/schemas';
import { createZodResolver } from '@/utils/zodResolver';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/feedback/Alert';
import { Modal } from '@/components/dialogs/Modal';

export function AdminRosterPage() {
  const classrooms = useAppStore((s) => s.classrooms);
  const students = useAppStore((s) => s.students);
  const addClassroom = useAppStore((s) => s.addClassroom);
  const addStudent = useAppStore((s) => s.addStudent);
  const addToast = useUiStore((s) => s.addToast);

  const [classroomModalOpen, setClassroomModalOpen] = useState(false);
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [studentError, setStudentError] = useState('');
  const [isSavingClassroom, setIsSavingClassroom] = useState(false);
  const [isSavingStudent, setIsSavingStudent] = useState(false);

  const classroomForm = useForm<ClassroomFormValues>({
    resolver: createZodResolver(classroomFormSchema),
    defaultValues: { name: '', gradeLevel: '', advisorName: '' },
  });

  const studentForm = useForm<StudentFormValues>({
    resolver: createZodResolver(studentFormSchema),
    defaultValues: {
      studentCode: '',
      fullName: '',
      classroomId: classrooms[0]?.id ?? '',
    },
  });

  const handleAddClassroom = async (values: ClassroomFormValues) => {
    setIsSavingClassroom(true);
    try {
      await addClassroom(values);
      addToast('success', UI.admin.roster.classroomSaved);
      classroomForm.reset();
      setClassroomModalOpen(false);
    } finally {
      setIsSavingClassroom(false);
    }
  };

  const handleAddStudent = async (values: StudentFormValues) => {
    const duplicate = students.some(
      (s) => s.studentCode === values.studentCode.trim()
    );
    if (duplicate) {
      setStudentError(UI.admin.roster.duplicateStudentCode);
      return;
    }
    setStudentError('');
    setIsSavingStudent(true);
    try {
      await addStudent(values);
      addToast('success', UI.admin.roster.studentSaved);
      studentForm.reset({
        studentCode: '',
        fullName: '',
        classroomId: classrooms[0]?.id ?? '',
      });
      setStudentModalOpen(false);
    } finally {
      setIsSavingStudent(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-12 gap-6">
        <Card className="col-span-5 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-semibold text-slate-900">
              {UI.common.labels.classroom}
            </h3>
            <Button size="sm" onClick={() => setClassroomModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {UI.admin.roster.addClassroom}
            </Button>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3">{UI.admin.roster.classroomName}</th>
                <th className="px-4 py-3">{UI.admin.roster.advisorName}</th>
                <th className="px-6 py-3 text-right">
                  {UI.admin.roster.studentCount}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {classrooms.map((cls) => {
                const count = students.filter(
                  (s) => s.classroomId === cls.id
                ).length;
                return (
                  <tr key={cls.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">{cls.name}</p>
                      <p className="text-xs text-slate-500">{cls.gradeLevel}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {cls.advisorName}
                    </td>
                    <td className="px-6 py-3.5 text-right font-medium text-slate-800">
                      {count} {UI.common.units.people}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        <Card className="col-span-7 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-semibold text-slate-900">
              {UI.roles.student}
            </h3>
            <Button size="sm" onClick={() => setStudentModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {UI.admin.roster.addStudent}
            </Button>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-6 py-3">{UI.admin.roster.studentCode}</th>
                <th className="px-4 py-3">{UI.admin.roster.studentName}</th>
                <th className="px-6 py-3">{UI.common.labels.classroom}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {students.map((std) => {
                const cls = classrooms.find((c) => c.id === std.classroomId);
                return (
                  <tr key={std.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-mono text-xs text-slate-600">
                      {std.studentCode}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {std.fullName}
                    </td>
                    <td className="px-6 py-3 text-slate-600">
                      {cls?.name ?? UI.common.labels.noNote}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>

      <Modal
        isOpen={classroomModalOpen}
        onClose={() => setClassroomModalOpen(false)}
        title={UI.admin.roster.addClassroom}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={classroomForm.handleSubmit(handleAddClassroom)}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.roster.classroomName}
            </label>
            <input
              type="text"
              {...classroomForm.register('name')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {classroomForm.formState.errors.name && (
              <p className="mt-1 text-xs text-rose-600">
                {classroomForm.formState.errors.name.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.roster.gradeLevel}
            </label>
            <input
              type="text"
              {...classroomForm.register('gradeLevel')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {classroomForm.formState.errors.gradeLevel && (
              <p className="mt-1 text-xs text-rose-600">
                {classroomForm.formState.errors.gradeLevel.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.roster.advisorName}
            </label>
            <input
              type="text"
              {...classroomForm.register('advisorName')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {classroomForm.formState.errors.advisorName && (
              <p className="mt-1 text-xs text-rose-600">
                {classroomForm.formState.errors.advisorName.message}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isSavingClassroom}
              onClick={() => setClassroomModalOpen(false)}
            >
              {UI.common.actions.cancel}
            </Button>
            <Button
              type="submit"
              isLoading={isSavingClassroom}
              loadingText={UI.common.loading.saving}
            >
              {UI.common.actions.save}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        title={UI.admin.roster.addStudent}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={studentForm.handleSubmit(handleAddStudent)}
          className="space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.roster.studentCode}
            </label>
            <input
              type="text"
              {...studentForm.register('studentCode')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {studentForm.formState.errors.studentCode && (
              <p className="mt-1 text-xs text-rose-600">
                {studentForm.formState.errors.studentCode.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.roster.studentName}
            </label>
            <input
              type="text"
              {...studentForm.register('fullName')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {studentForm.formState.errors.fullName && (
              <p className="mt-1 text-xs text-rose-600">
                {studentForm.formState.errors.fullName.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.common.labels.classroom}
            </label>
            <select
              {...studentForm.register('classroomId')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {classrooms.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          {studentError && <Alert variant="error">{studentError}</Alert>}

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isSavingStudent}
              onClick={() => setStudentModalOpen(false)}
            >
              {UI.common.actions.cancel}
            </Button>
            <Button
              type="submit"
              isLoading={isSavingStudent}
              loadingText={UI.common.loading.saving}
            >
              {UI.common.actions.save}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pencil, Plus } from 'lucide-react';
import { UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useUiStore } from '@/stores/ui.store';
import type { UserRecord } from '@/types/common.types';
import {
  userEditFormSchema,
  userFormSchema,
  type UserFormValues,
} from '@/validations/forms/schemas';
import { createZodResolver } from '@/utils/zodResolver';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { UserStatusBadge } from '@/components/ui/StatusBadges';
import { Alert } from '@/components/feedback/Alert';
import { Modal } from '@/components/dialogs/Modal';

export function AdminUsersPage() {
  const users = useAppStore((s) => s.users);
  const classrooms = useAppStore((s) => s.classrooms);
  const students = useAppStore((s) => s.students);
  const saveUser = useAppStore((s) => s.saveUser);
  const toggleUserStatus = useAppStore((s) => s.toggleUserStatus);
  const addToast = useUiStore((s) => s.addToast);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const isEditingRef = useRef(false);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  const createResolver = createZodResolver(userFormSchema);
  const editResolver = createZodResolver(userEditFormSchema);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<UserFormValues>({
    resolver: (values, context, options) =>
      (isEditingRef.current ? editResolver : createResolver)(
        values,
        context,
        options
      ),
    defaultValues: {
      username: '',
      password: '',
      fullName: '',
      email: '',
      role: 'teacher',
      classroomId: '',
      studentId: '',
    },
  });

  const watchedRole = watch('role');

  const openCreateModal = () => {
    isEditingRef.current = false;
    setEditingUser(null);
    setFormError('');
    reset({
      username: '',
      password: '',
      fullName: '',
      email: '',
      role: 'teacher',
      classroomId: classrooms[0]?.id ?? '',
      studentId: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (user: UserRecord) => {
    isEditingRef.current = true;
    setEditingUser(user);
    setFormError('');
    reset({
      username: user.username,
      password: '',
      fullName: user.fullName,
      email: user.email ?? '',
      role: user.role,
      classroomId: user.classroomId ?? '',
      studentId: user.studentId ?? '',
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: UserFormValues) => {
    const duplicate = users.find(
      (u) => u.username === values.username.trim() && u.id !== editingUser?.id
    );
    if (duplicate) {
      setFormError(UI.admin.users.duplicateUsername);
      return;
    }

    setIsSaving(true);
    try {
      await saveUser({
        id: editingUser?.id,
        username: values.username.trim(),
        password: values.password,
        fullName: values.fullName.trim(),
        email: values.email?.trim() || undefined,
        role: values.role,
        classroomId: values.role === 'admin' ? undefined : values.classroomId,
        studentId: values.role === 'student' ? values.studentId : undefined,
      });

      addToast('success', UI.admin.users.saveSuccess);
      setModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (userId: string) => {
    setTogglingUserId(userId);
    try {
      await toggleUserStatus(userId);
      addToast('info', UI.admin.users.toggleSuccess);
    } finally {
      setTogglingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          {UI.admin.users.addUser}
        </Button>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
            <tr>
              <th className="px-6 py-3.5">{UI.admin.users.fullName}</th>
              <th className="px-4 py-3.5">{UI.admin.users.username}</th>
              <th className="px-4 py-3.5">{UI.admin.users.role}</th>
              <th className="px-4 py-3.5">{UI.common.labels.classroom}</th>
              <th className="px-4 py-3.5">{UI.admin.users.status}</th>
              <th className="px-6 py-3.5 text-right">
                {UI.admin.users.actions}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {users.map((u) => {
              const cls = classrooms.find((c) => c.id === u.classroomId);
              return (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5 font-medium text-slate-900">
                    <div>{u.fullName}</div>
                    {u.email && (
                      <div className="text-xs font-normal text-slate-500">
                        {u.email}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                    {u.username}
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">
                    {UI.roles[u.role]}
                  </td>
                  <td className="px-4 py-3.5 text-slate-600">
                    {cls?.name ?? UI.common.labels.noNote}
                  </td>
                  <td className="px-4 py-3.5">
                    <UserStatusBadge status={u.status} />
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditModal(u)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {UI.common.actions.edit}
                      </Button>
                      <Button
                        size="sm"
                        variant={u.status === 'active' ? 'danger' : 'success'}
                        isLoading={togglingUserId === u.id}
                        loadingText={UI.common.loading.updatingStatus}
                        onClick={() => handleToggleStatus(u.id)}
                      >
                        {u.status === 'active'
                          ? UI.admin.users.suspend
                          : UI.admin.users.activate}
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingUser ? UI.admin.users.editUser : UI.admin.users.addUser
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.users.fullName}
            </label>
            <input
              type="text"
              {...register('fullName')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.fullName && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.fullName.message}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.users.email}
            </label>
            <input
              type="email"
              {...register('email')}
              placeholder={UI.admin.users.emailPlaceholder}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.admin.users.username}
              </label>
              <input
                type="text"
                {...register('username')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.username && (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.username.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.admin.users.password}
              </label>
              <input
                type="text"
                {...register('password')}
                placeholder={
                  editingUser ? 'เว้นว่างหากไม่เปลี่ยนรหัสผ่าน' : undefined
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.password && (
                <p className="mt-1 text-xs text-rose-600">
                  {errors.password.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {UI.admin.users.role}
            </label>
            <select
              {...register('role')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="teacher">{UI.roles.teacher}</option>
              <option value="student">{UI.roles.student}</option>
              <option value="admin">{UI.roles.admin}</option>
            </select>
          </div>

          {watchedRole !== 'admin' && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.admin.users.classroom}
              </label>
              <select
                {...register('classroomId')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">{UI.common.labels.noNote}</option>
                {classrooms.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {watchedRole === 'student' && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {UI.teacher.checkIn.studentName}
              </label>
              <select
                {...register('studentId')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">{UI.common.labels.noNote}</option>
                {students.map((std) => (
                  <option key={std.id} value={std.id}>
                    {std.studentCode} {UI.common.punctuation.dash}{' '}
                    {std.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          {formError && <Alert variant="error">{formError}</Alert>}

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isSaving}
              onClick={() => setModalOpen(false)}
            >
              {UI.common.actions.cancel}
            </Button>
            <Button
              type="submit"
              isLoading={isSaving}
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

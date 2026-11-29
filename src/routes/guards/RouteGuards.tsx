import { Navigate, Outlet } from 'react-router';
import { ROUTES, UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import type { UserRole } from '@/types/common.types';
import { Button } from '@/components/ui/Button';

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'teacher':
      return ROUTES.TEACHER.DASHBOARD;
    case 'student':
      return ROUTES.STUDENT.OVERVIEW;
    case 'admin':
      return ROUTES.ADMIN.USERS;
  }
}

export function SetupOnlyGuard() {
  const needsAccountSetup = useAuthStore((s) => s.needsAccountSetup);
  const user = useAuthStore((s) => s.currentUser);

  if (!needsAccountSetup) {
    return (
      <Navigate
        to={user ? getDefaultRouteForRole(user.role) : ROUTES.PUBLIC.LOGIN}
        replace
      />
    );
  }

  return <Outlet />;
}

export function ResetPasswordGuard() {
  const needsAccountSetup = useAuthStore((s) => s.needsAccountSetup);
  const resetContext = useAuthStore((s) => s.resetContext);

  if (needsAccountSetup) {
    return <Navigate to={ROUTES.PUBLIC.SETUP} replace />;
  }

  if (!resetContext.hasToken) {
    return <Navigate to={ROUTES.PUBLIC.LOGIN} replace />;
  }

  return <Outlet />;
}

export function PublicOnlyGuard() {
  const needsAccountSetup = useAuthStore((s) => s.needsAccountSetup);
  const resetContext = useAuthStore((s) => s.resetContext);
  const user = useAuthStore((s) => s.currentUser);

  if (needsAccountSetup) {
    return <Navigate to={ROUTES.PUBLIC.SETUP} replace />;
  }

  if (resetContext.hasToken) {
    return <Navigate to={ROUTES.PUBLIC.RESET_PASSWORD} replace />;
  }

  if (user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <Outlet />;
}

export function ProtectedRoleGuard({
  allowedRoles,
}: {
  allowedRoles: UserRole[];
}) {
  const needsAccountSetup = useAuthStore((s) => s.needsAccountSetup);
  const resetContext = useAuthStore((s) => s.resetContext);
  const user = useAuthStore((s) => s.currentUser);
  const singleUserFullAccess = useAppStore(
    (s) => s.settings.singleUserFullAccess
  );

  if (needsAccountSetup) {
    return <Navigate to={ROUTES.PUBLIC.SETUP} replace />;
  }

  if (resetContext.hasToken) {
    return <Navigate to={ROUTES.PUBLIC.RESET_PASSWORD} replace />;
  }

  if (!user) {
    return <Navigate to={ROUTES.PUBLIC.LOGIN} replace />;
  }

  const hasAccess =
    allowedRoles.includes(user.role) ||
    (Boolean(singleUserFullAccess) && user.role === 'admin');

  if (!hasAccess) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <h2 className="text-lg font-semibold text-slate-900">
          {UI.auth.unauthorizedTitle}
        </h2>
        <p className="text-sm text-slate-600">
          {UI.auth.unauthorizedDescription}
        </p>
        <a href={`#${getDefaultRouteForRole(user.role)}`}>
          <Button>{UI.common.actions.back}</Button>
        </a>
      </div>
    );
  }

  return <Outlet />;
}

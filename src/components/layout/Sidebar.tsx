import { NavLink, useNavigate } from 'react-router';
import { ROUTES, UI } from '@/constants';
import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import type { UserRole } from '@/types/common.types';
import { resolveAvatarUrl } from '@/utils/images';
import { getAppLogoSrc } from '@/utils/logo';
import { AppIcon, type AppIconName } from '@/components/common/AppIcon';

interface NavItem {
  to: string;
  label: string;
  icon: AppIconName;
}

const roleNavMap: Record<UserRole, NavItem[]> = {
  teacher: [
    {
      to: ROUTES.TEACHER.DASHBOARD,
      label: UI.navigation.teacher.dashboard,
      icon: 'dashboard',
    },
    {
      to: ROUTES.TEACHER.CHECK_IN,
      label: UI.navigation.teacher.checkIn,
      icon: 'checkIn',
    },
    {
      to: ROUTES.TEACHER.EVIDENCES,
      label: UI.navigation.teacher.evidences,
      icon: 'evidences',
    },
    {
      to: ROUTES.TEACHER.REPORTS,
      label: UI.navigation.teacher.reports,
      icon: 'reports',
    },
  ],
  student: [
    {
      to: ROUTES.STUDENT.OVERVIEW,
      label: UI.navigation.student.overview,
      icon: 'overview',
    },
    {
      to: ROUTES.STUDENT.HISTORY,
      label: UI.navigation.student.history,
      icon: 'history',
    },
    {
      to: ROUTES.STUDENT.MY_EVIDENCES,
      label: UI.navigation.student.myEvidences,
      icon: 'myEvidences',
    },
  ],
  admin: [
    {
      to: ROUTES.ADMIN.USERS,
      label: UI.navigation.admin.users,
      icon: 'users',
    },
    {
      to: ROUTES.ADMIN.ROSTER,
      label: UI.navigation.admin.roster,
      icon: 'roster',
    },
    {
      to: ROUTES.ADMIN.SETTINGS,
      label: UI.navigation.admin.settings,
      icon: 'settings',
    },
  ],
};

export function Sidebar() {
  const navigate = useNavigate();
  const settings = useAppStore((s) => s.settings);
  const user = useAuthStore((s) => s.currentUser);
  const logout = useAuthStore((s) => s.logout);

  if (!user) return null;

  const navItems =
    user.role === 'admin' && settings.singleUserFullAccess
      ? [...roleNavMap.admin, ...roleNavMap.teacher]
      : roleNavMap[user.role];

  const handleLogout = () => {
    logout();
    navigate(ROUTES.PUBLIC.LOGIN, { replace: true });
  };

  return (
    <aside className="flex h-screen w-72 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex items-start gap-3 border-b border-slate-200 px-5 py-5">
        <img
          src={getAppLogoSrc()}
          alt={UI.system.name}
          className="h-10 w-10 shrink-0 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-bold text-slate-900">
            {UI.system.name}
          </h1>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {settings.systemOwner}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            <AppIcon name={item.icon} className="h-4.5 w-4.5 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="flex items-center gap-3">
          <img
            src={resolveAvatarUrl(user.avatarKey)}
            alt={user.fullName}
            className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {user.fullName}
            </p>
            <p className="truncate text-xs text-slate-500">
              {UI.roles[user.role]}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title={UI.common.actions.logout}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 cursor-pointer"
          >
            <AppIcon name="logout" className="h-3.5 w-3.5" />
            <span>{UI.common.actions.logout}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

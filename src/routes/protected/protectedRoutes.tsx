import { Navigate, type RouteObject } from 'react-router';
import { ROUTES } from '@/constants';
import { AppLayout } from '@/components/layout/AppLayout';
import { ProtectedRoleGuard } from '@/routes/guards/RouteGuards';
import { TeacherDashboardPage } from '@/pages/teacher/TeacherDashboardPage';
import { TeacherCheckInPage } from '@/pages/teacher/TeacherCheckInPage';
import { TeacherEvidencesPage } from '@/pages/teacher/TeacherEvidencesPage';
import { TeacherReportsPage } from '@/pages/teacher/TeacherReportsPage';
import { StudentOverviewPage } from '@/pages/student/StudentOverviewPage';
import { StudentHistoryPage } from '@/pages/student/StudentHistoryPage';
import { StudentEvidencesPage } from '@/pages/student/StudentEvidencesPage';
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { AdminRosterPage } from '@/pages/admin/AdminRosterPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';

export const protectedRoutes: RouteObject[] = [
  {
    element: <ProtectedRoleGuard allowedRoles={['teacher']} />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            path: ROUTES.TEACHER.ROOT,
            element: <Navigate to={ROUTES.TEACHER.DASHBOARD} replace />,
          },
          {
            path: ROUTES.TEACHER.DASHBOARD,
            element: <TeacherDashboardPage />,
          },
          {
            path: ROUTES.TEACHER.CHECK_IN,
            element: <TeacherCheckInPage />,
          },
          {
            path: ROUTES.TEACHER.EVIDENCES,
            element: <TeacherEvidencesPage />,
          },
          {
            path: ROUTES.TEACHER.REPORTS,
            element: <TeacherReportsPage />,
          },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoleGuard allowedRoles={['student']} />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            path: ROUTES.STUDENT.ROOT,
            element: <Navigate to={ROUTES.STUDENT.OVERVIEW} replace />,
          },
          {
            path: ROUTES.STUDENT.OVERVIEW,
            element: <StudentOverviewPage />,
          },
          {
            path: ROUTES.STUDENT.HISTORY,
            element: <StudentHistoryPage />,
          },
          {
            path: ROUTES.STUDENT.MY_EVIDENCES,
            element: <StudentEvidencesPage />,
          },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoleGuard allowedRoles={['admin']} />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            path: ROUTES.ADMIN.ROOT,
            element: <Navigate to={ROUTES.ADMIN.USERS} replace />,
          },
          {
            path: ROUTES.ADMIN.USERS,
            element: <AdminUsersPage />,
          },
          {
            path: ROUTES.ADMIN.ROSTER,
            element: <AdminRosterPage />,
          },
          {
            path: ROUTES.ADMIN.SETTINGS,
            element: <AdminSettingsPage />,
          },
        ],
      },
    ],
  },
];

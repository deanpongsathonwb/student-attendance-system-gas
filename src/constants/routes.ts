export const ROUTES = {
  PUBLIC: {
    LOGIN: '/',
    SETUP: '/setup',
    RESET_PASSWORD: '/reset-password',
  },
  TEACHER: {
    ROOT: '/teacher',
    DASHBOARD: '/teacher/dashboard',
    CHECK_IN: '/teacher/check-in',
    EVIDENCES: '/teacher/evidences',
    REPORTS: '/teacher/reports',
  },
  STUDENT: {
    ROOT: '/student',
    OVERVIEW: '/student/overview',
    HISTORY: '/student/history',
    MY_EVIDENCES: '/student/my-evidences',
  },
  ADMIN: {
    ROOT: '/admin',
    USERS: '/admin/users',
    ROSTER: '/admin/roster',
    SETTINGS: '/admin/settings',
  },
} as const;

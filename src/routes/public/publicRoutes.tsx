import type { RouteObject } from 'react-router';
import { ROUTES } from '@/constants';
import { AccountSetupPage } from '@/pages/AccountSetupPage';
import { LoginPage } from '@/pages/LoginPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import {
  PublicOnlyGuard,
  ResetPasswordGuard,
  SetupOnlyGuard,
} from '@/routes/guards/RouteGuards';

export const publicRoutes: RouteObject[] = [
  {
    element: <SetupOnlyGuard />,
    children: [
      {
        path: ROUTES.PUBLIC.SETUP,
        element: <AccountSetupPage />,
      },
    ],
  },
  {
    element: <ResetPasswordGuard />,
    children: [
      {
        path: ROUTES.PUBLIC.RESET_PASSWORD,
        element: <ResetPasswordPage />,
      },
    ],
  },
  {
    element: <PublicOnlyGuard />,
    children: [
      {
        path: ROUTES.PUBLIC.LOGIN,
        element: <LoginPage />,
      },
    ],
  },
];

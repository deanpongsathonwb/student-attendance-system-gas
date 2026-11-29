import { createElement } from 'react';
import { createHashRouter, Navigate } from 'react-router';
import { ROUTES } from '@/constants';
import { publicRoutes } from './public/publicRoutes';
import { protectedRoutes } from './protected/protectedRoutes';

export const appRouter = createHashRouter([
  ...publicRoutes,
  ...protectedRoutes,
  {
    path: '*',
    element: createElement(Navigate, {
      to: ROUTES.PUBLIC.LOGIN,
      replace: true,
    }),
  },
]);

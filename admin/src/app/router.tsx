import { ErrorView } from '@deploycraft/ui';
import { createBrowserRouter, isRouteErrorResponse, Navigate, useRouteError } from 'react-router';
import { AdminShell } from '@/components/admin-shell';
import { AuditPage } from '@/features/audit';
import { PlansPage } from '@/features/plans';
import { ProjectsPage } from '@/features/projects';
import { ReportsPage } from '@/features/reports';
import { SubAdminsPage } from '@/features/sub-admins';
import { SystemPage } from '@/features/system';
import { UsersPage } from '@/features/users';

function RouteError() {
  const error = useRouteError();
  let message: string | undefined;
  if (isRouteErrorResponse(error)) message = error.statusText;
  else if (error instanceof Error) message = error.message;

  return (
    <ErrorView
      title="Something went wrong"
      message={message}
      onRetry={() => window.location.reload()}
    />
  );
}

export const router = createBrowserRouter(
  [
    {
      ErrorBoundary: RouteError,
      Component: AdminShell,
      children: [
        { index: true, element: <Navigate to="/users" replace /> },
        { path: 'users', Component: UsersPage },
        { path: 'projects', Component: ProjectsPage },
        { path: 'sub-admins', Component: SubAdminsPage },
        { path: 'plans', Component: PlansPage },
        { path: 'system', Component: SystemPage },
        { path: 'reports', Component: ReportsPage },
        { path: 'audit', Component: AuditPage },
        { path: '*', element: <ErrorView title="Page not found" /> },
      ],
    },
  ],
  { basename: '/admin' },
);

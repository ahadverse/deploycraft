import { ErrorView } from '@deploycraft/ui';
import { createBrowserRouter, isRouteErrorResponse, useRouteError } from 'react-router';

function HomePage() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">DeployCraft Admin</h1>
    </main>
  );
}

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
      children: [
        { path: '/', Component: HomePage },
        { path: '*', element: <ErrorView title="Page not found" /> },
      ],
    },
  ],
  { basename: '/admin' },
);

import { ApiRequestError, createQueryClient } from '@deploycraft/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { toast, Toaster } from 'sonner';
import { router } from './app/router';
import { endSession } from './app/session';
import './index.css';

const queryClient = createQueryClient((error, meta) => {
  if (meta?.silent) return;
  if (error instanceof ApiRequestError && error.status === 401) {
    endSession(queryClient);
    toast.error('Your admin session has ended. Sign in again.');
    return;
  }
  // Lists and dialogs that show the error themselves.
  if (meta?.inlineError) return;
  toast.error(error.message);
});
// Every admin mutation runs in a dialog or form that shows its own error.
queryClient.setDefaultOptions({
  ...queryClient.getDefaultOptions(),
  mutations: { meta: { inlineError: true } },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  </StrictMode>,
);

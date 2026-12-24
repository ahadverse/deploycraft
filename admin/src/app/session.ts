import { apiFetch, ApiRequestError } from '@deploycraft/api-client';
import type { AdminSession } from '@deploycraft/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

// The admin app has its own sign-in (email + password), separate from the user login.

export const SESSION_KEY = ['admin', 'session'] as const;

/** The signed-in admin, or null when nobody is signed in to the admin app. */
export function useAdminSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: async (): Promise<AdminSession | null> => {
      try {
        return await apiFetch<AdminSession>('/admin/me');
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 401) return null;
        throw error;
      }
    },
    retry: false,
    staleTime: 60_000,
  });
}

/** Drops everything cached for the old session and shows the sign-in screen. */
export function endSession(queryClient: QueryClient) {
  queryClient.removeQueries({
    predicate: ({ queryKey }) =>
      !(queryKey[0] === SESSION_KEY[0] && queryKey[1] === SESSION_KEY[1]),
  });
  queryClient.setQueryData(SESSION_KEY, null);
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      apiFetch<AdminSession>('/admin/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (admin) => queryClient.setQueryData(SESSION_KEY, admin),
    // The sign-in form shows the error itself.
    meta: { silent: true },
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return async () => {
    await apiFetch<void>('/admin/auth/logout', { method: 'POST' }).catch(() => undefined);
    endSession(queryClient);
  };
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) =>
      apiFetch<void>('/admin/auth/password', { method: 'POST', body: JSON.stringify(body) }),
    meta: { silent: true },
  });
}

'use client';

import { ApiRequestError, apiFetch } from '@deploycraft/api-client';
import { authUserSchema, type AuthUser } from '@deploycraft/shared';
import { Button } from '@deploycraft/ui';
import { Eye, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

export function SessionControls() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    apiFetch<unknown>('/me')
      .then((response) => {
        const parsed = authUserSchema.safeParse(response);
        if (!parsed.success) throw new Error('The server returned an invalid user profile');
        if (active) setUser(parsed.data);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiRequestError && error.status === 401) return;
        if (active)
          toast.error(error instanceof Error ? error.message : 'Could not check login status');
      })
      .finally(() => {
        if (active) setSessionChecked(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const logout = async () => {
    setLoggingOut(true);
    try {
      await apiFetch<void>('/auth/logout', { method: 'POST' });
      setUser(null);
      // A "log in as user" tab was opened by the admin panel: close it when the browser lets us.
      if (user?.impersonatedBy) window.close();
      router.replace('/login');
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not log out');
    } finally {
      setLoggingOut(false);
    }
  };

  if (!sessionChecked) {
    return <span aria-label="Checking login status" className="size-8" />;
  }

  if (!user) {
    return (
      <Button variant="outline" size="sm" render={<Link href="/login" />}>
        Sign in
      </Button>
    );
  }

  if (user.impersonatedBy) {
    const viewer = user.impersonatedBy.name ?? 'an admin';
    return createPortal(
      <div
        role="status"
        className="fixed inset-x-0 bottom-4 z-50 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full border border-amber-300 bg-amber-50 py-1.5 pr-1.5 pl-4 text-sm text-amber-900 shadow-lg"
      >
        <Eye className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 truncate">
          Viewing as <strong>{user.name ?? user.email ?? 'this user'}</strong> · read-only ({viewer})
        </span>
        <Button size="sm" variant="outline" className="rounded-full" disabled={loggingOut} onClick={() => void logout()}>
          {loggingOut ? 'Exiting…' : 'Exit'}
        </Button>
      </div>,
      document.body,
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="hidden max-w-40 truncate text-sm text-muted-foreground sm:inline">
        {user.name ?? user.email ?? 'Account'}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={loggingOut}
        onClick={() => void logout()}
        aria-label="Log out"
      >
        <LogOut />
        {loggingOut ? 'Signing out…' : 'Log out'}
      </Button>
    </div>
  );
}

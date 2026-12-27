'use client';

import { ApiRequestError, apiFetch } from '@deploycraft/api-client';
import { authUserSchema, type AuthUser } from '@deploycraft/shared';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@deploycraft/ui';
import { ChevronDown, Eye, LogOut, Settings } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { UserAvatar } from './user-avatar';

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
          Viewing as <strong>{user.name ?? user.email ?? 'this user'}</strong> · read-only ({viewer}
          )
        </span>
        <Button
          size="sm"
          variant="outline"
          className="rounded-full"
          disabled={loggingOut}
          onClick={() => void logout()}
        >
          {loggingOut ? 'Exiting…' : 'Exit'}
        </Button>
      </div>,
      document.body,
    );
  }

  const name = user.name ?? user.email ?? 'Account';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-full p-0.5 transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 sm:pr-2.5"
      >
        <UserAvatar user={user} />
        <span className="hidden max-w-40 truncate text-sm font-medium sm:inline">{name}</span>
        <ChevronDown className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-2rem)]">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1.5">
            <span className="block truncate text-sm font-medium text-foreground">{name}</span>
            {user.name && user.email && (
              <span className="block truncate font-normal">{user.email}</span>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="px-2 py-1.5" render={<Link href="/settings" />}>
          <Settings />
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem
          className="px-2 py-1.5"
          variant="destructive"
          disabled={loggingOut}
          onClick={() => void logout()}
        >
          <LogOut />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

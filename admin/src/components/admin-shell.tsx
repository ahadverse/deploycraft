import {
  Avatar,
  AvatarFallback,
  Badge,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@deploycraft/ui';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAdminSession, useSignOut } from '@/app/session';
import { SessionError, SessionLoading, SignInScreen } from '@/components/auth-screens';
import { ChangePasswordDialog } from '@/components/change-password-dialog';
import type { NavItem } from '@/types/navigation';

/** `area`: the permission a sub-admin needs; 'super': super admins only; none: every admin. */
export const NAV_ITEMS: (NavItem & { area?: string })[] = [
  { to: '/users', label: 'Users', area: 'users' },
  { to: '/projects', label: 'Projects', area: 'projects' },
  { to: '/sub-admins', label: 'Sub-admins', area: 'super' },
  { to: '/plans', label: 'Plans', area: 'plans' },
  { to: '/system', label: 'System', area: 'system' },
  { to: '/reports', label: 'Reports', area: 'reports' },
  { to: '/audit', label: 'Audit log' },
];

const ROLE_LABEL = { SUPER_ADMIN: 'Super admin', SUB_ADMIN: 'Sub-admin' } as const;

/** Admin layout: checks the admin session, then shows the sidebar, header and the page. */
export function AdminShell() {
  const session = useAdminSession();
  const signOut = useSignOut();
  const [changingPassword, setChangingPassword] = useState(false);

  if (session.isPending) return <SessionLoading />;
  if (session.isError) {
    return (
      <SessionError
        message={session.error.message}
        onRetry={() => void session.refetch()}
        retrying={session.isFetching}
      />
    );
  }
  const admin = session.data;
  if (!admin) return <SignInScreen />;

  const navItems = NAV_ITEMS.filter((item) => {
    if (!item.area || admin.role === 'SUPER_ADMIN') return true;
    return item.area !== 'super' && admin.permissions.includes(item.area);
  });
  const displayName = admin.name ?? admin.email;

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-56 shrink-0 border-r bg-sidebar p-4 md:block">
        <div className="mb-6 flex items-center gap-2 px-2">
          <span className="text-lg font-semibold tracking-tight">DeployCraft</span>
          <Badge variant="secondary">Admin</Badge>
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'block rounded-md px-2 py-1.5 text-sm hover:bg-muted',
                  isActive && 'bg-muted font-medium',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b px-6 py-3">
          <nav className="flex gap-2 overflow-x-auto md:hidden">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} className="text-sm whitespace-nowrap">
                {item.label}
              </NavLink>
            ))}
          </nav>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="ml-auto flex items-center gap-3 rounded-md px-2 py-1 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Account menu"
            >
              <Avatar>
                <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="hidden text-sm sm:block">
                <span className="block font-medium">{displayName}</span>
                <span className="block text-xs text-muted-foreground">
                  {ROLE_LABEL[admin.role]}
                </span>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  <span className="block font-medium text-foreground">{displayName}</span>
                  <span className="block text-xs font-normal">{admin.email}</span>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setChangingPassword(true)}>
                Change password
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => void signOut()}>
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
      <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
    </div>
  );
}

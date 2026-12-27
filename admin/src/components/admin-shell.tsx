import {
  Avatar,
  AvatarFallback,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  LogoMark,
} from '@deploycraft/ui';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAdminSession, useSignOut } from '@/app/session';
import { SessionError, SessionLoading, SignInScreen } from '@/components/auth-screens';
import { ChangePasswordDialog } from '@/components/change-password-dialog';
import { Icon } from '@/components/icons';
import { TopProgress } from '@/components/loading';
import type { NavItem } from '@/types/navigation';

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: 'chart' }],
  },
  {
    label: 'Manage',
    items: [
      { to: '/users', label: 'Users', icon: 'users', area: 'users' },
      { to: '/projects', label: 'Projects', icon: 'folder', area: 'projects' },
      { to: '/deployments', label: 'Deployments', icon: 'rocket', area: 'projects' },
      { to: '/reports', label: 'Abuse reports', icon: 'flag', area: 'reports' },
    ],
  },
  {
    label: 'Platform',
    items: [
      { to: '/plans', label: 'Plans', icon: 'layers', area: 'plans' },
      { to: '/sub-admins', label: 'Sub-admins', icon: 'shield', area: 'super' },
      { to: '/system', label: 'System health', icon: 'activity', area: 'system' },
      { to: '/audit', label: 'Audit log', icon: 'scroll' },
    ],
  },
];

const ROLE_LABEL = { SUPER_ADMIN: 'Super admin', SUB_ADMIN: 'Sub-admin' } as const;

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark className="size-8 shrink-0" />
      <div className="leading-tight">
        <p className="text-sm font-semibold tracking-tight">DeployCraft</p>
        <p className="text-xs text-muted-foreground">Admin console</p>
      </div>
    </div>
  );
}

function Nav({ groups, onNavigate }: { groups: typeof NAV_GROUPS; onNavigate?: () => void }) {
  return (
    <nav className="space-y-6" aria-label="Admin">
      {groups.map((group) => (
        <div key={group.label} className="space-y-1">
          <p className="px-3 text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase">
            {group.label}
          </p>
          {group.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-sidebar-foreground hover:bg-muted hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    name={item.icon}
                    className={cn(
                      'size-4 shrink-0',
                      isActive
                        ? 'text-primary'
                        : 'text-muted-foreground group-hover:text-foreground',
                    )}
                  />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

/** Admin layout: checks the admin session, then a sidebar (a drawer on phones), header and page. */
export function AdminShell() {
  const session = useAdminSession();
  const signOut = useSignOut();
  const location = useLocation();
  const [changingPassword, setChangingPassword] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // The drawer closes on Escape, and the page behind it does not scroll while it is open.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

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

  const allowed = (item: NavItem) =>
    !item.area ||
    admin.role === 'SUPER_ADMIN' ||
    (item.area !== 'super' && admin.permissions.includes(item.area));
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter(allowed) })).filter(
    (g) => g.items.length > 0,
  );
  const current = groups
    .flatMap((g) => g.items)
    .find((i) => (i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to)));
  const displayName = admin.name ?? admin.email;

  return (
    <div className="min-h-screen">
      <TopProgress />
      {/* Sidebar: fixed on wide screens. */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-16 items-center border-b px-5">
          <Brand />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">
          <Nav groups={groups} />
        </div>
        <div className="border-t p-4 text-xs text-muted-foreground">
          Signed in as <span className="font-medium text-foreground">{ROLE_LABEL[admin.role]}</span>
        </div>
      </aside>

      {/* Drawer: the same menu on phones and tablets. */}
      <div
        className={cn('fixed inset-0 z-50 lg:hidden', drawerOpen ? 'visible' : 'invisible')}
        aria-hidden={!drawerOpen}
      >
        <button
          type="button"
          aria-label="Close menu"
          tabIndex={drawerOpen ? 0 : -1}
          onClick={() => setDrawerOpen(false)}
          className={cn(
            'absolute inset-0 bg-slate-900/30 backdrop-blur-[2px] transition-opacity duration-200',
            drawerOpen ? 'opacity-100' : 'opacity-0',
          )}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={cn(
            'absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar shadow-xl transition-transform duration-200 ease-out',
            drawerOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <div className="flex h-16 items-center justify-between border-b px-5">
            <Brand />
            <button
              type="button"
              aria-label="Close menu"
              tabIndex={drawerOpen ? 0 : -1}
              onClick={() => setDrawerOpen(false)}
              className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Icon name="x" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-5">
            <Nav groups={groups} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </aside>
      </div>

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-card/80 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
            className="grid size-9 place-items-center rounded-lg border bg-card text-foreground shadow-xs hover:bg-muted lg:hidden"
          >
            <Icon name="menu" />
          </button>
          <p className="truncate text-sm font-medium text-muted-foreground">
            Admin <span className="text-muted-foreground/50">/</span>{' '}
            <span className="text-foreground">{current?.label ?? 'Overview'}</span>
          </p>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="ml-auto flex items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Account menu"
            >
              <Avatar className="size-8">
                <AvatarFallback className="bg-secondary text-xs font-semibold text-secondary-foreground">
                  {displayName.slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="hidden text-sm sm:block">
                <span className="block max-w-40 truncate font-medium">{displayName}</span>
                <span className="block text-xs text-muted-foreground">
                  {ROLE_LABEL[admin.role]}
                </span>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto max-w-[calc(100vw-2rem)] min-w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  <span className="block font-medium text-foreground">{displayName}</span>
                  <span className="block text-xs font-normal break-all">{admin.email}</span>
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
        {/* Keyed by path: each page fades in when you open it. */}
        <main
          key={location.pathname}
          className="page-in mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8"
        >
          <Outlet />
        </main>
      </div>
      <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
    </div>
  );
}

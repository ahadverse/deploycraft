'use client';

import { Button, cn } from '@deploycraft/ui';
import {
  BarChart3,
  Bell,
  Clock,
  FolderGit2,
  Home,
  Menu,
  Rocket,
  ScrollText,
  Settings,
  Siren,
  Tags,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, useState, type ReactNode } from 'react';
import { Brand } from './brand';
import { CommandMenu } from './command-menu';
import { SessionControls } from './session-controls';
import { ThemeToggle } from './theme-toggle';

const navGroups = [
  {
    label: 'Build',
    items: [
      { label: 'Overview', href: '/', icon: Home },
      { label: 'Projects', href: '/projects', icon: FolderGit2 },
      { label: 'Deployments', href: '/deployments', icon: Rocket },
      { label: 'Releases', href: '/releases', icon: Tags },
    ],
  },
  {
    label: 'Operate',
    items: [
      { label: 'Incidents', href: '/incidents', icon: Siren },
      { label: 'Analytics', href: '/analytics', icon: BarChart3 },
      { label: 'Crons', href: '/crons', icon: Clock },
      { label: 'Audit log', href: '/audit', icon: ScrollText },
    ],
  },
  {
    label: 'Account',
    items: [
      { label: 'Notifications', href: '/notifications', icon: Bell },
      { label: 'Settings', href: '/settings', icon: Settings },
    ],
  },
];

function NavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate: () => void }) {
  return navGroups.map((group) => (
    <div key={group.label} className="space-y-1">
      <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
      {group.items.map((item) => {
        const active =
          pathname !== null &&
          (item.href === '/' ? pathname === '/' : pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200',
              active
                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                : 'text-sidebar-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <item.icon
              className={cn(
                'size-4 transition duration-200 group-hover:scale-110',
                active ? 'text-brand' : 'text-muted-foreground group-hover:text-brand',
              )}
              aria-hidden
            />
            {item.label}
          </Link>
        );
      })}
    </div>
  ));
}

function ActiveNavLinks({ onNavigate }: { onNavigate: () => void }) {
  return <NavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link
        href="/"
        onClick={() => setMobileOpen(false)}
        className="flex h-16 items-center border-b px-5"
      >
        <Brand />
      </Link>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {/* The current path is request data: the links render first, then the highlight. */}
        <Suspense fallback={<NavLinks pathname={null} onNavigate={() => setMobileOpen(false)} />}>
          <ActiveNavLinks onNavigate={() => setMobileOpen(false)} />
        </Suspense>
      </nav>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full">
      {/* The menu is dark in both themes. */}
      <aside className="dark bg-sidebar text-sidebar-foreground sticky top-0 hidden h-screen w-64 shrink-0 border-r md:block">
        {sidebar}
      </aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            aria-label="Close menu"
            className="absolute inset-0 animate-in bg-black/50 duration-200 fade-in"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="dark bg-sidebar text-sidebar-foreground absolute inset-y-0 left-0 w-64 animate-in border-r duration-250 ease-out slide-in-from-left">
            {sidebar}
          </aside>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-card/85 sticky top-0 z-40 flex h-16 items-center gap-3 border-b px-4 backdrop-blur md:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </Button>
          <CommandMenu />
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <SessionControls />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="page-enter mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

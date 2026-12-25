'use client';

import { Button, Separator, cn } from '@deploycraft/ui';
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
import { CommandMenu } from './command-menu';
import { SessionControls } from './session-controls';
import { ThemeToggle } from './theme-toggle';

const navItems = [
  { label: 'Overview', href: '/', icon: Home },
  { label: 'Projects', href: '/projects', icon: FolderGit2 },
  { label: 'Deployments', href: '/deployments', icon: Rocket },
  { label: 'Releases', href: '/releases', icon: Tags },
  { label: 'Incidents', href: '/incidents', icon: Siren },
  { label: 'Analytics', href: '/analytics', icon: BarChart3 },
  { label: 'Crons', href: '/crons', icon: Clock },
  { label: 'Audit log', href: '/audit', icon: ScrollText },
  { label: 'Notifications', href: '/notifications', icon: Bell },
  { label: 'Settings', href: '/settings', icon: Settings },
];

function NavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate: () => void }) {
  return navItems.map((item) => {
    const active =
      pathname !== null && (item.href === '/' ? pathname === '/' : pathname.startsWith(item.href));
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        className={cn(
          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          active
            ? 'bg-sidebar-accent text-sidebar-accent-foreground'
            : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        )}
      >
        <item.icon className="size-4" />
        {item.label}
      </Link>
    );
  });
}

function ActiveNavLinks({ onNavigate }: { onNavigate: () => void }) {
  return <NavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2 px-4">
        <div className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg">
          <Rocket className="size-4" />
        </div>
        <span className="font-semibold">DeployCraft</span>
      </div>
      <Separator />
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {/* The current path is request data: the links render first, then the highlight. */}
        <Suspense fallback={<NavLinks pathname={null} onNavigate={() => setMobileOpen(false)} />}>
          <ActiveNavLinks onNavigate={() => setMobileOpen(false)} />
        </Suspense>
      </nav>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full">
      <aside className="bg-sidebar text-sidebar-foreground sticky top-0 hidden h-screen w-64 shrink-0 border-r md:block">
        {sidebar}
      </aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="bg-sidebar text-sidebar-foreground absolute inset-y-0 left-0 w-64 border-r">
            {sidebar}
          </aside>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/80 sticky top-0 z-40 flex h-14 items-center gap-3 border-b px-4 backdrop-blur">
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
            <SessionControls />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}

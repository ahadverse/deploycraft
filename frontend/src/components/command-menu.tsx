'use client';

import {
  Button,
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@deploycraft/ui';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const pages = [
  { label: 'Sign in', href: '/login' },
  { label: 'Overview', href: '/' },
  { label: 'Projects', href: '/projects' },
  { label: 'Deployments', href: '/deployments' },
  { label: 'Releases', href: '/releases' },
  { label: 'Incidents', href: '/incidents' },
  { label: 'Analytics', href: '/analytics' },
  { label: 'Crons', href: '/crons' },
  { label: 'Audit log', href: '/audit' },
  { label: 'Notifications', href: '/notifications' },
  { label: 'Settings', href: '/settings' },
];

export function CommandMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <Button
        variant="outline"
        className="text-muted-foreground h-9 w-full max-w-xs min-w-0 shrink justify-start gap-2"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" />
        <span className="min-w-0 flex-1 truncate text-left">Search or jump to…</span>
        <kbd className="bg-muted hidden rounded border px-1.5 text-xs lg:inline">Ctrl K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command>
          <CommandInput placeholder="Type a page name…" />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup heading="Pages">
              {pages.map((page) => (
                <CommandItem
                  key={page.href}
                  value={page.label}
                  onSelect={() => {
                    setOpen(false);
                    router.push(page.href);
                  }}
                >
                  {page.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

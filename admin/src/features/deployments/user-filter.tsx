import { cn } from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import { Spinner } from '@/components/loading';
import { Initials } from '@/components/status-badge';
import { searchUserOptions } from './api';

/**
 * Picks one user to filter by. Typing searches users by name or email; the chosen user's
 * id goes in the URL, and `fallbackLabel` names a user that came from the URL.
 */
export function UserFilter({
  value,
  onChange,
  fallbackLabel,
}: {
  value: string;
  onChange: (id: string) => void;
  fallbackLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  const [picked, setPicked] = useState<{ id: string; label: string }>();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setTerm(text), 250);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const users = useQuery({
    queryKey: ['admin', 'user-options', term],
    queryFn: () => searchUserOptions(term),
    enabled: open,
    staleTime: 30_000,
    retry: false,
    meta: { silent: true },
  });

  const choose = (id: string, label = '') => {
    setPicked(id ? { id, label } : undefined);
    onChange(id);
    setOpen(false);
    setText('');
  };

  const label = value
    ? picked?.id === value
      ? picked.label
      : (fallbackLabel ?? `User #${value}`)
    : 'All users';

  return (
    <div ref={box} className="relative">
      <div
        className={cn(
          'flex h-9 items-center rounded-lg border bg-card text-sm shadow-xs',
          value && 'border-primary/40',
        )}
      >
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex h-full max-w-56 items-center gap-2 rounded-lg px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <Icon name="users" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className={cn('truncate', value && 'text-secondary-foreground')}>{label}</span>
          {!value && (
            <Icon name="chevronDown" className="size-3.5 shrink-0 text-muted-foreground" />
          )}
        </button>
        {value && (
          <button
            type="button"
            aria-label="Clear the user filter"
            onClick={() => choose('')}
            className="mr-1 grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Icon name="x" className="size-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute top-full left-0 z-30 mt-1 w-72 overflow-hidden rounded-xl border bg-popover shadow-lg">
          <div className="relative border-b">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search name or email"
              aria-label="Search users"
              className="h-10 w-full bg-transparent pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul role="listbox" className="max-h-72 overflow-y-auto p-1">
            {users.isPending && (
              <li className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground">
                <Spinner /> Searching…
              </li>
            )}
            {users.isError && (
              <li className="px-3 py-3 text-sm text-muted-foreground">
                {users.error.message || 'The user list could not be loaded.'}
              </li>
            )}
            {users.data?.data.length === 0 && (
              <li className="px-3 py-3 text-sm text-muted-foreground">No users match.</li>
            )}
            {users.data?.data.map((u) => {
              const name = u.name ?? u.email ?? `User #${u.id}`;
              const selected = String(u.id) === value;
              return (
                <li key={u.id} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => choose(String(u.id), name)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted',
                      selected && 'bg-muted',
                    )}
                  >
                    <Initials text={name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{u.name ?? '—'}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {u.email ?? ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

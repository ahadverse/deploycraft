'use client';

import { cn } from '@deploycraft/ui';
import { useEffect, useRef } from 'react';

interface TabBarProps<T extends string> {
  label: string;
  tabs: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}

/** A row of tabs; on a phone it scrolls sideways and keeps the open tab in view. */
export function TabBar<T extends string>({ label, tabs, value, onChange }: TabBarProps<T>) {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const open = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (bar.current && open) bar.current.scrollLeft = open.offsetLeft - 24;
  }, [value]);

  return (
    <div
      ref={bar}
      role="tablist"
      aria-label={label}
      className="relative flex gap-1 overflow-x-auto border-b [scrollbar-width:none]"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            'shrink-0 rounded-t-md border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:bg-muted',
            value === tab.id
              ? 'border-brand text-brand'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

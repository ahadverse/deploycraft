import { cn } from '@deploycraft/ui';
import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/** A small turning circle for buttons and inline waits. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('size-4 animate-spin', className)}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * A thin bar along the top of the page while anything loads or saves. It waits 150 ms before
 * showing, so quick answers do not flash it, and fills to the end before it fades out.
 */
export function TopProgress() {
  const busy = useIsFetching() + useIsMutating() > 0;
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');

  useEffect(() => {
    if (busy) {
      const timer = setTimeout(() => setState('running'), 150);
      return () => clearTimeout(timer);
    }
    const finish = setTimeout(() => setState((s) => (s === 'running' ? 'done' : s)), 0);
    const hide = setTimeout(() => setState('idle'), 400);
    return () => {
      clearTimeout(finish);
      clearTimeout(hide);
    };
  }, [busy]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5"
      role="progressbar"
      aria-hidden={state === 'idle'}
      aria-label="Loading"
    >
      <div
        className={cn(
          'h-full bg-primary shadow-[0_0_8px] shadow-primary/50',
          state === 'idle' && 'w-0 opacity-0',
          state === 'running' && 'progress-run',
          state === 'done' && 'w-full opacity-0 transition-[width,opacity] duration-300',
        )}
      />
    </div>
  );
}

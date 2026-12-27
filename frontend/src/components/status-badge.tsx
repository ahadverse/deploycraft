import { cn } from '@deploycraft/ui';
import type { ReactNode } from 'react';
import { statusLabel } from '@/lib/format';

type Tone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const TONES: Record<Tone, string> = {
  success:
    'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/20',
  info: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-400/10 dark:text-indigo-300 dark:ring-indigo-400/25',
  warning:
    'bg-amber-50 text-amber-800 ring-amber-600/25 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/20',
  danger:
    'bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-400/10 dark:text-red-300 dark:ring-red-400/20',
  neutral:
    'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-400/10 dark:text-slate-300 dark:ring-slate-400/20',
};

/** What each status of a project, environment, deployment, release, incident or run means. */
const STATUS_TONES: Record<string, Tone> = {
  ACTIVE: 'success',
  HEALTHY: 'success',
  SUCCESS: 'success',
  RELEASED: 'success',
  RESOLVED: 'success',
  BUILDING: 'info',
  RUNNING: 'info',
  IN_PROGRESS: 'info',
  INVESTIGATING: 'info',
  VERIFIED: 'info',
  SEV3: 'info',
  PENDING: 'warning',
  DEGRADED: 'warning',
  MITIGATED: 'warning',
  ROLLED_BACK: 'warning',
  SEV2: 'warning',
  FAILED: 'danger',
  DOWN: 'danger',
  OPEN: 'danger',
  SUSPENDED: 'danger',
  SEV1: 'danger',
};

const MOVING = ['BUILDING', 'RUNNING'];

/** A soft coloured label with a dot. The text always says the status, never the colour alone. */
export function StatusBadge({ status, children }: { status: string; children?: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONES[STATUS_TONES[status] ?? 'neutral'],
      )}
    >
      <span
        aria-hidden
        className={cn(
          'size-1.5 rounded-full bg-current',
          MOVING.includes(status) && 'motion-safe:animate-pulse',
        )}
      />
      {children ?? statusLabel(status)}
    </span>
  );
}

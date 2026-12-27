'use client';

import type { DeploymentStep } from '@deploycraft/shared';
import { cn } from '@deploycraft/ui';
import { Check, Circle, Loader2, MinusCircle, X } from 'lucide-react';
import { duration } from './format';

const STEPS = [
  'CLONE',
  'INSTALL',
  'BUILD',
  'PUSH',
  'START',
  'HEALTH_CHECK',
  'TRAFFIC_SWITCH',
  'CLEANUP',
] as const;

const LABELS: Record<(typeof STEPS)[number], string> = {
  CLONE: 'Clone',
  INSTALL: 'Install',
  BUILD: 'Build',
  PUSH: 'Push',
  START: 'Start',
  HEALTH_CHECK: 'Health check',
  TRAFFIC_SWITCH: 'Traffic switch',
  CLEANUP: 'Clean up',
};

function StepIcon({ status }: { status: string }) {
  if (status === 'SUCCESS')
    return <Check className="size-4 text-emerald-600 dark:text-emerald-400" />;
  if (status === 'FAILED') return <X className="size-4 text-destructive" />;
  if (status === 'RUNNING') return <Loader2 className="size-4 animate-spin text-brand" />;
  if (status === 'SKIPPED') return <MinusCircle className="size-4 text-muted-foreground" />;
  return <Circle className="size-4 text-muted-foreground" />;
}

/** T29: the eight build steps in order, with status and time. */
export function DeploymentStepper({ steps, now }: { steps: DeploymentStep[]; now: number }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map((name, index) => {
        // A step can be recorded twice when a job is run again: the last one counts.
        const step = steps.findLast((s) => s.name === name);
        const status = step?.status ?? 'PENDING';
        return (
          <li
            key={name}
            className={cn(
              'flex items-center gap-3 rounded-lg border bg-muted/30 p-3 text-sm',
              status === 'RUNNING' && 'border-brand/50 bg-brand/5',
              status === 'FAILED' && 'border-destructive/50 bg-destructive/5',
            )}
          >
            <StepIcon status={status} />
            <div className="min-w-0">
              <div className="font-medium">
                {index + 1}. {LABELS[name]}
              </div>
              <div className="text-xs text-muted-foreground">
                {status === 'PENDING' || status === 'SKIPPED'
                  ? status.toLowerCase()
                  : `${status.toLowerCase()} · ${duration(step?.startedAt ?? null, step?.finishedAt ?? null, now)}`}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

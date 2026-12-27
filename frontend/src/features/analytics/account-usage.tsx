'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
  Skeleton,
} from '@deploycraft/ui';
import { useQuery } from '@tanstack/react-query';
import { bytes } from '@/lib/format';
import { getAccountUsage } from './api';

interface MeterProps {
  label: string;
  used: number;
  allowed: number;
  format?: (value: number) => string;
}

function Meter({ label, used, allowed, format = String }: MeterProps) {
  const share = allowed > 0 ? used / allowed : 1;
  const percent = Math.min(share * 100, 100);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          <span className="font-medium text-foreground">{format(used)}</span> of {format(allowed)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            'grow h-full rounded-full transition-[width] duration-700',
            share >= 1 ? 'bg-destructive' : share >= 0.8 ? 'bg-amber-500' : 'bg-primary',
          )}
          // A little use still shows.
          style={{ width: used > 0 ? `max(${percent}%, 4px)` : 0 }}
        />
      </div>
      {share >= 1 && <p className="text-xs text-destructive">Used up</p>}
      {share >= 0.8 && share < 1 && <p className="text-xs text-muted-foreground">Almost used up</p>}
    </div>
  );
}

/** What the account used this month of what its plan allows, deleted projects included. */
export function AccountUsage() {
  const usage = useQuery({
    queryKey: ['account-usage'],
    queryFn: getAccountUsage,
    refetchInterval: 30_000,
  });
  const u = usage.data;
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });

  return (
    <Card>
      <CardHeader>
        <CardTitle>This month’s usage</CardTitle>
        <CardDescription>
          {u
            ? `All your projects together, on the ${u.plan.name} plan. Starts again on ${day(u.resetsAt)}.`
            : 'All your projects together'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {usage.isPending ? (
          <Skeleton className="h-16" />
        ) : !u ? (
          <p className="text-sm text-destructive">Could not load the usage.</p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-6 md:grid-cols-3">
              <Meter
                label="Bandwidth"
                used={u.bandwidth}
                allowed={u.plan.bandwidth}
                format={bytes}
              />
              <Meter label="Build minutes" used={u.buildMinutes} allowed={u.plan.buildMinutes} />
              <Meter label="Projects" used={u.projects} allowed={u.plan.maxProjects} />
            </div>
            {(u.deleted.bandwidth > 0 || u.deleted.buildMinutes > 0) && (
              <p className="text-xs text-muted-foreground">
                Includes {bytes(u.deleted.bandwidth)} and {u.deleted.buildMinutes} build minutes of
                projects you deleted. Deleting a project does not give its usage back.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

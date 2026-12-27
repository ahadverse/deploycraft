'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowUpDown, Cpu, MemoryStick, MousePointerClick } from 'lucide-react';
import { StatCard } from '@/components/stat-card';
import { bytes } from '@/lib/format';
import { getUsage, type UsageResponse } from './api';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The worker measures this often. */
const REFRESH_MS = 15_000;

/** A project's usage over the last days, asked again as new measurements come in. */
export function useUsage(projectId: number, days: number) {
  return useQuery({
    queryKey: ['analytics-usage', projectId, days],
    queryFn: () => {
      const now = Date.now();
      return getUsage(
        projectId,
        new Date(now - days * DAY_MS).toISOString(),
        new Date(now).toISOString(),
      );
    },
    enabled: projectId > 0,
    refetchInterval: REFRESH_MS,
  });
}

const percent = (value: number) =>
  value > 0 && value < 0.1 ? '< 0.1%' : `${value.toFixed(value < 10 ? 1 : 0)}%`;

export function UsageTiles({ usage, days }: { usage?: UsageResponse; days: number }) {
  const live = usage?.live;
  const sum = (pick: (row: UsageResponse['hourly'][number]) => number) =>
    (usage?.hourly ?? []).reduce((total, row) => total + pick(row), 0);
  const requests = sum((row) => row.requests);
  const errors = sum((row) => row.s5xx);
  const value = (text: string) => (usage ? text : '…');

  return (
    <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        icon={Cpu}
        label="CPU"
        value={value(live ? percent(live.cpuPercent) : '—')}
        detail={live ? 'Right now, of 1 CPU' : 'Nothing is running'}
      />
      <StatCard
        icon={MemoryStick}
        label="Memory"
        value={value(live ? `${Math.round(live.memoryMb)} MB` : '—')}
        detail={live ? 'Right now, of 512 MB per site' : 'Nothing is running'}
      />
      <StatCard
        icon={ArrowUpDown}
        label="Bandwidth"
        value={value(bytes(sum((row) => Number(row.bytes))))}
        detail={`Sent to visitors in the last ${days} days`}
      />
      <StatCard
        icon={MousePointerClick}
        label="Requests"
        value={value(requests.toLocaleString())}
        detail={`Last ${days} days · ${errors.toLocaleString()} server errors`}
      />
    </div>
  );
}

/** The tiles on a project's own page. */
export function ProjectUsage({ projectId }: { projectId: number }) {
  const days = 30;
  const usage = useUsage(projectId, days);
  if (usage.isError) return <p className="text-sm text-destructive">Could not load the usage.</p>;
  return <UsageTiles usage={usage.data} days={days} />;
}

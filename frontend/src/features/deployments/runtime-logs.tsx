'use client';

import { apiFetch } from '@deploycraft/api-client';
import type { RuntimeLogLine } from '@deploycraft/shared';
import { Button, EmptyState, Input, Select, Skeleton } from '@deploycraft/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { dateTime } from '@/lib/format';

const RANGES = [
  { id: '15m', label: 'Last 15 minutes', ms: 15 * 60_000 },
  { id: '1h', label: 'Last hour', ms: 60 * 60_000 },
  { id: '6h', label: 'Last 6 hours', ms: 6 * 60 * 60_000 },
  { id: '24h', label: 'Last 24 hours', ms: 24 * 60 * 60_000 },
  { id: '7d', label: 'Last 7 days', ms: 7 * 24 * 60 * 60_000 },
] as const;
type Range = (typeof RANGES)[number]['id'];

const LIMIT = 500;
const AUTO_REFRESH_MS = 5_000;

function fetchRuntimeLogs(id: number, range: Range, search: string) {
  const ms = RANGES.find((r) => r.id === range)?.ms ?? 60 * 60_000;
  const query = new URLSearchParams({
    since: new Date(Date.now() - ms).toISOString(),
    limit: String(LIMIT),
  });
  if (search) query.set('search', search);
  return apiFetch<RuntimeLogLine[]>(`/deployments/${id}/runtime-logs?${query.toString()}`);
}

/** T60: what the running app printed, newest first, read from Loki. */
export function RuntimeLogs({ deploymentId }: { deploymentId: number }) {
  const [range, setRange] = useState<Range>('1h');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [auto, setAuto] = useState(false);

  const logs = useQuery({
    queryKey: ['runtime-logs', deploymentId, range, search],
    queryFn: () => fetchRuntimeLogs(deploymentId, range, search),
    placeholderData: keepPreviousData,
    refetchInterval: auto ? AUTO_REFRESH_MS : false,
    retry: false,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSearch(draft.trim());
  };

  return (
    <div className="space-y-3">
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Time range"
          value={range}
          onChange={(e) => setRange(e.target.value as Range)}
        >
          {RANGES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </Select>
        <Input
          className="w-56"
          placeholder="Search the lines"
          aria-label="Search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
        {search && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft('');
              setSearch('');
            }}
          >
            Clear
          </Button>
        )}
        <div className="ml-auto flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            Auto-refresh
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={logs.isFetching}
            onClick={() => void logs.refetch()}
          >
            <RefreshCw className={logs.isFetching ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        </div>
      </form>

      {logs.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : logs.isError ? (
        <EmptyState
          tone="error"
          title="Could not load runtime logs"
          description={logs.error.message}
        />
      ) : logs.data.length === 0 ? (
        <EmptyState
          title="No log lines"
          description={
            search
              ? 'No line in this time range matches the search.'
              : 'The app has not printed anything in this time range.'
          }
        />
      ) : (
        <>
          <div className="max-h-[28rem] overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">
            {logs.data.map((l, i) => (
              <div key={`${l.ts}-${i}`} className="flex gap-3 py-0.5">
                <time className="shrink-0 text-muted-foreground" dateTime={l.ts}>
                  {dateTime(l.ts)}
                </time>
                <span className="whitespace-pre-wrap break-all">{l.line}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {logs.data.length === LIMIT
              ? `Showing the newest ${LIMIT} lines. Narrow the time range or search to see older ones.`
              : `${logs.data.length} lines, newest first.`}
          </p>
        </>
      )}
    </div>
  );
}

import type { RuntimeLogLine, runtimeLogQuerySchema } from '@deploycraft/shared';
import type { z } from 'zod';
import { config } from '@/core/config';
import { AppError } from '@/core/errors/app-error';

// T60: what a running app printed, read back from Loki. The runtime-logs worker job pushes every
// line under service="deploycraft-app", starting with "deployment_id=<id> project_id=<id> ".

type Query = z.infer<typeof runtimeLogQuerySchema>;

const DEFAULT_WINDOW_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;

type LokiResponse = {
  data?: { result?: { values?: [string, string][] }[] };
};

/** A LogQL string literal: the same escapes as JSON. */
const logqlString = (value: string) => JSON.stringify(value);

const unavailable = (cause?: unknown) =>
  new AppError(503, 'LOGS_UNAVAILABLE', 'Runtime logs are not reachable right now', undefined, {
    cause,
  });

export async function readRuntimeLogs(
  deploymentId: number,
  { since, limit, search }: Query,
): Promise<RuntimeLogLine[]> {
  const prefix = `deployment_id=${deploymentId} `;
  let query = `{service="deploycraft-app"} |= ${logqlString(prefix)}`;
  if (search) query += ` |= ${logqlString(search)}`;

  const now = Date.now();
  const start = since ? Date.parse(since) : now - DEFAULT_WINDOW_MS;
  const params = new URLSearchParams({
    query,
    start: `${BigInt(start) * 1_000_000n}`,
    end: `${BigInt(now) * 1_000_000n}`,
    limit: String(limit),
    direction: 'backward',
  });

  let response: Response;
  try {
    response = await fetch(
      `${config.LOKI_URL.replace(/\/$/, '')}/loki/api/v1/query_range?${params.toString()}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
  } catch (error) {
    throw unavailable(error);
  }
  if (!response.ok) throw unavailable(new Error(`Loki returned HTTP ${response.status}`));

  const body = (await response.json()) as LokiResponse;
  const lines: (RuntimeLogLine & { ns: bigint })[] = [];
  for (const stream of body.data?.result ?? []) {
    for (const [ns, raw] of stream.values ?? []) {
      // Drop the "deployment_id=.. project_id=.. " the worker put in front.
      const line = raw.startsWith(prefix)
        ? raw.slice(prefix.length).replace(/^project_id=\d+ /, '')
        : raw;
      const nanos = BigInt(ns);
      lines.push({ ns: nanos, ts: new Date(Number(nanos / 1_000_000n)).toISOString(), line });
    }
  }
  // Several streams can come back: merge them, newest first.
  lines.sort((a, b) => (a.ns === b.ns ? 0 : a.ns < b.ns ? 1 : -1));
  return lines.slice(0, limit).map(({ ts, line }) => ({ ts, line }));
}

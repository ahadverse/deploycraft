import { open, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { addUsage } from '@/core/usage';

// Caddy writes one line for each visit to a user's site (the `usage` snippet in the Caddyfile).
// The line names the account and the project, so it counts even after the project is deleted.

const HOUR_MS = 60 * 60 * 1000;
const MAX_READ = 8 * 1024 * 1024;
const START_AGAIN_AT = 20 * 1024 * 1024;

interface Visits {
  userId: number;
  projectId: number;
  hour: Date;
  requests: number;
  s2xx: number;
  s4xx: number;
  s5xx: number;
  bytes: number;
}

/** Adds the lines up by project and hour. Lines that are not visits are left out. */
export function countVisits(lines: string): Visits[] {
  const all = new Map<string, Visits>();
  for (const line of lines.split('\n')) {
    let entry: { logger?: string; ts?: number; size?: number; status?: number };
    try {
      entry = JSON.parse(line) as typeof entry;
    } catch {
      continue;
    }
    const [, user, project] = /\.u(\d+)-p(\d+)$/.exec(entry.logger ?? '') ?? [];
    if (!user || !project || !entry.ts) continue;
    const hour = Math.floor((entry.ts * 1000) / HOUR_MS) * HOUR_MS;
    const key = `${project}-${hour}`;
    const visits = all.get(key) ?? {
      userId: Number(user),
      projectId: Number(project),
      hour: new Date(hour),
      requests: 0,
      s2xx: 0,
      s4xx: 0,
      s5xx: 0,
      bytes: 0,
    };
    const status = Math.floor((entry.status ?? 0) / 100);
    visits.requests += 1;
    visits.bytes += entry.size ?? 0;
    if (status === 2) visits.s2xx += 1;
    if (status === 4) visits.s4xx += 1;
    if (status === 5) visits.s5xx += 1;
    all.set(key, visits);
  }
  return [...all.values()];
}

const addVisits = (v: Visits) => prisma.$executeRaw`
  INSERT INTO request_stats_hourly AS row (project_id, hour, requests, s2xx, s4xx, s5xx, bytes)
  SELECT p.id, ${v.hour.toISOString()}::timestamp, ${v.requests}::int, ${v.s2xx}::int,
    ${v.s4xx}::int, ${v.s5xx}::int, ${v.bytes}::bigint
  FROM projects p WHERE p.id = ${v.projectId}
  ON CONFLICT (project_id, hour) DO UPDATE SET
    requests = row.requests + excluded.requests, s2xx = row.s2xx + excluded.s2xx,
    s4xx = row.s4xx + excluded.s4xx, s5xx = row.s5xx + excluded.s5xx,
    bytes = row.bytes + excluded.bytes`;

/** Counts the visits logged since the last time. */
export async function syncVisits(dir = config.CADDY_LOGS_DIR): Promise<void> {
  const mark = join(dir, 'sites.offset');
  const log = await open(join(dir, 'sites.log'), 'r+').catch((error: NodeJS.ErrnoException) => {
    // No site has been visited yet.
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!log) return;
  try {
    const { size } = await log.stat();
    let offset = Number(await readFile(mark, 'utf8').catch(() => '0'));
    if (!(offset <= size)) offset = 0;

    const buffer = Buffer.alloc(Math.min(size - offset, MAX_READ));
    const { bytesRead } = await log.read(buffer, 0, buffer.length, offset);
    // The last line may still be being written.
    const end = buffer.subarray(0, bytesRead).lastIndexOf('\n') + 1;
    if (end > 0) {
      const visits = countVisits(buffer.toString('utf8', 0, end));
      await prisma.$transaction(
        visits.flatMap((v) => [addVisits(v), addUsage({ ...v, at: v.hour, bandwidth: v.bytes })]),
      );
      offset += end;
      await writeFile(mark, String(offset));
    }
    // Caddy only appends, so an emptied file goes on from the start.
    if (offset > START_AGAIN_AT && (await log.stat()).size === offset) {
      await log.truncate(0);
      await writeFile(mark, '0');
    }
  } finally {
    await log.close();
  }
}

import { prisma } from './db';

// What each account uses: build time, bandwidth, CPU and memory, by project and day (UTC).
// A row belongs to the account. When its project is deleted the row stays, without the project,
// so nobody gets a fresh month by deleting a project and adding it again.

export const GB = 1_000_000_000;

export interface Measured {
  userId: number;
  projectId: number;
  at: Date;
  buildMinutes?: number;
  bandwidth?: number;
  cpuSeconds?: number;
  /** One sample of the memory in use. The row keeps the average of the day. */
  memoryMb?: number;
}

/** Adds to the project's row of that day. Not run until it is awaited, or given to a transaction. */
export function addUsage(m: Measured) {
  const memory = m.memoryMb ?? 0;
  const samples = m.memoryMb === undefined ? 0 : 1;
  // A project that was deleted meanwhile still counts for its owner.
  return prisma.$executeRaw`
    INSERT INTO usage_daily AS row (
      user_id, project_id, date, build_minutes, bandwidth, cpu_seconds, memory_mb_avg,
      memory_samples, updated_at
    )
    SELECT u.id, (SELECT p.id FROM projects p WHERE p.id = ${m.projectId}),
      ${m.at.toISOString().slice(0, 10)}::date, ${m.buildMinutes ?? 0}::int,
      ${Math.round(m.bandwidth ?? 0)}::bigint, ${m.cpuSeconds ?? 0}::double precision,
      ${memory}::double precision, ${samples}::int, now()
    FROM users u WHERE u.id = ${m.userId}
    ON CONFLICT (project_id, date) DO UPDATE SET
      build_minutes = row.build_minutes + excluded.build_minutes,
      bandwidth = row.bandwidth + excluded.bandwidth,
      cpu_seconds = row.cpu_seconds + excluded.cpu_seconds,
      memory_mb_avg = (row.memory_mb_avg * row.memory_samples + excluded.memory_mb_avg)
        / greatest(row.memory_samples + excluded.memory_samples, 1),
      memory_samples = row.memory_samples + excluded.memory_samples,
      updated_at = now()`;
}

/** The account's total since the first of the month, with what deleted projects used in it. */
export async function accountUsage(userId: number, now = new Date()) {
  const [year, month] = [now.getUTCFullYear(), now.getUTCMonth()];
  const from = new Date(Date.UTC(year, month, 1));
  const sum = async (projectId?: null) => {
    const { _sum } = await prisma.usageDaily.aggregate({
      where: { userId, date: { gte: from }, ...(projectId === null ? { projectId } : {}) },
      _sum: { buildMinutes: true, bandwidth: true },
    });
    return { buildMinutes: _sum.buildMinutes ?? 0, bandwidth: Number(_sum.bandwidth ?? 0) };
  };
  const [total, deleted] = await Promise.all([sum(), sum(null)]);
  return { ...total, deleted, from, resetsAt: new Date(Date.UTC(year, month + 1, 1)) };
}

/** Why the account may not build now, in words for the user, or null when it may. */
export async function planLimitReached(
  userId: number,
  plan: { name: string; buildMinutes: number; bandwidthGb: number },
): Promise<string | null> {
  const used = await accountUsage(userId);
  const over =
    used.buildMinutes >= plan.buildMinutes
      ? `${plan.buildMinutes} build minutes`
      : used.bandwidth >= plan.bandwidthGb * GB
        ? `${plan.bandwidthGb} GB of bandwidth`
        : null;
  if (!over) return null;
  const day = used.resetsAt.toLocaleDateString('en', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  return `Your ${plan.name} plan's ${over} for this month are used up. They start again on ${day}. Projects you deleted this month count too.`;
}

export interface LiveUsage {
  /** Of one CPU: 100 is a whole one. */
  cpuPercent: number;
  memoryMb: number;
}

/** Where the worker leaves the last measurement of a project's containers, in Redis. */
export const liveUsageKey = (projectId: number) => `deploycraft:usage:${projectId}`;

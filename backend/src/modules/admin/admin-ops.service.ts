import { pingDatabase, prisma } from '@/core/db';
import { conflict, notFound } from '@/core/errors/app-error';
import { queueHealth } from '@/core/queue';
import type { IRequestUser } from '@/modules/auth';

// T57: system health and abuse reports.

const DB_TIMEOUT_MS = 5_000;

const databaseHealth = async () => {
  const started = performance.now();
  try {
    await Promise.race([
      pingDatabase(),
      new Promise((_resolve, reject) =>
        setTimeout(() => reject(new Error('No answer within 5 seconds')), DB_TIMEOUT_MS).unref(),
      ),
    ]);
    return { up: true, latencyMs: Math.round(performance.now() - started) };
  } catch (error) {
    return { up: false, latencyMs: null, error: (error as Error).message };
  }
};

const systemHealth = async () => {
  const [database, { redis, queues }] = await Promise.all([databaseHealth(), queueHealth()]);
  return { checkedAt: new Date(), database, redis, queues };
};

const reportSelect = {
  id: true,
  reporterEmail: true,
  reason: true,
  details: true,
  status: true,
  note: true,
  resolvedAt: true,
  createdAt: true,
  project: { select: { id: true, name: true, slug: true, status: true } },
  user: { select: { id: true, name: true, email: true } },
  resolvedBy: { select: { id: true, name: true } },
} as const;

const listReports = async ({
  page,
  limit,
  status,
}: {
  page: number;
  limit: number;
  status?: 'PENDING' | 'RESOLVED' | 'DISMISSED';
}) => {
  const where = status ? { status } : {};
  const [items, total] = await Promise.all([
    prisma.abuseReport.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: reportSelect,
    }),
    prisma.abuseReport.count({ where }),
  ]);
  return { items, total };
};

/** A report is decided once: resolved or dismissed, by whom and when. */
const decideReport = async (
  id: number,
  admin: IRequestUser,
  status: 'RESOLVED' | 'DISMISSED',
  note: string | null | undefined,
) => {
  const report = await prisma.abuseReport.findUnique({ where: { id }, select: { status: true } });
  if (!report) throw notFound('Report not found');
  if (report.status !== 'PENDING') throw conflict(`This report is already ${report.status.toLowerCase()}`);
  return prisma.abuseReport.update({
    where: { id },
    data: { status, note: note ?? null, resolvedById: admin.userId, resolvedAt: new Date() },
    select: reportSelect,
  });
};

export const AdminOpsService = { systemHealth, listReports, decideReport };

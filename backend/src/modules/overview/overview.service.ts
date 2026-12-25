import { prisma } from '@/core/db';
import type { IRequestUser } from '@/modules/auth';

const RECENT = 5;
const OPEN_INCIDENT = ['OPEN', 'INVESTIGATING', 'MITIGATED'] as const;

/** The overview page (/): counts and the latest activity across the user's projects. */
const getOverview = async (user: IRequestUser, since: Date) => {
  const own = { project: { userId: user.userId } };
  const [projects, today, openIncidents, recentDeployments, recentReleases] = await Promise.all([
    prisma.project.count({ where: { userId: user.userId } }),
    prisma.deployment.groupBy({
      by: ['status'],
      where: { ...own, createdAt: { gte: since } },
      _count: { _all: true },
    }),
    prisma.incident.count({ where: { ...own, status: { in: [...OPEN_INCIDENT] } } }),
    prisma.deployment.findMany({
      where: own,
      orderBy: { createdAt: 'desc' },
      take: RECENT,
      select: {
        id: true,
        status: true,
        branch: true,
        commitSha: true,
        commitMessage: true,
        trigger: true,
        createdAt: true,
        project: { select: { id: true, name: true } },
        environment: { select: { name: true } },
      },
    }),
    prisma.release.findMany({
      where: own,
      orderBy: { createdAt: 'desc' },
      take: RECENT,
      select: {
        id: true,
        version: true,
        title: true,
        status: true,
        publishedAt: true,
        createdAt: true,
        project: { select: { id: true, name: true } },
      },
    }),
  ]);

  const byStatus = Object.fromEntries(today.map((row) => [row.status, row._count._all]));
  const count = (status: string) => byStatus[status] ?? 0;
  return {
    projects,
    deploymentsToday: {
      total: today.reduce((sum, row) => sum + row._count._all, 0),
      succeeded: count('SUCCESS'),
      failed: count('FAILED'),
      inProgress: count('PENDING') + count('BUILDING'),
    },
    openIncidents,
    recentDeployments,
    recentReleases,
  };
};

export const OverviewService = { getOverview };

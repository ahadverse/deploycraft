import type { AdminDashboard, AdminDashboardDay } from '@deploycraft/shared';
import { prisma } from '@/core/db';

// The admin dashboard: platform totals, a day-by-day series and breakdowns.

const DAY_MS = 86_400_000;
const OPEN_INCIDENT = ['OPEN', 'INVESTIGATING', 'MITIGATED'] as const;
const TOP_PROJECTS = 5;

type DayCount = { day: string; count: number };
type DayStatusCount = { day: string; status: string; count: number };

/** Midnight UTC, `days - 1` days ago: the window holds today and the days before it. */
const windowStart = (days: number, now = new Date()) => {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(today - (days - 1) * DAY_MS);
};

const dayKey = (date: Date) => date.toISOString().slice(0, 10);

/** Rows per day for a table's created_at (stored in UTC), from `since` on. */
const usersPerDay = (since: Date) => prisma.$queryRaw<DayCount[]>`
  SELECT to_char(created_at, 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
  FROM users WHERE created_at >= ${since} GROUP BY day`;

const projectsPerDay = (since: Date) => prisma.$queryRaw<DayCount[]>`
  SELECT to_char(created_at, 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
  FROM projects WHERE created_at >= ${since} GROUP BY day`;

const deploymentsPerDay = (since: Date) => prisma.$queryRaw<DayStatusCount[]>`
  SELECT to_char(created_at, 'YYYY-MM-DD') AS day, status::text AS status, COUNT(*)::int AS count
  FROM deployments WHERE created_at >= ${since} GROUP BY day, status`;

const getDashboard = async (days: number): Promise<AdminDashboard> => {
  const since = windowStart(days);
  const before = new Date(since.getTime() - days * DAY_MS);
  const inWindow = { createdAt: { gte: since } };
  const inPrevious = { createdAt: { gte: before, lt: since } };

  const [
    usersByStatus,
    projectsByStatus,
    newUsers,
    previousUsers,
    newProjects,
    previousProjects,
    deploymentStatuses,
    previousDeployments,
    pendingReports,
    openIncidents,
    signupRows,
    projectRows,
    deploymentRows,
    planCounts,
    busiest,
  ] = await Promise.all([
    prisma.user.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.project.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.user.count({ where: inWindow }),
    prisma.user.count({ where: inPrevious }),
    prisma.project.count({ where: inWindow }),
    prisma.project.count({ where: inPrevious }),
    prisma.deployment.groupBy({ by: ['status'], where: inWindow, _count: { _all: true } }),
    prisma.deployment.count({ where: inPrevious }),
    prisma.abuseReport.count({ where: { status: 'PENDING' } }),
    prisma.incident.count({ where: { status: { in: [...OPEN_INCIDENT] } } }),
    usersPerDay(since),
    projectsPerDay(since),
    deploymentsPerDay(since),
    prisma.user.groupBy({ by: ['planId'], _count: { _all: true } }),
    prisma.deployment.groupBy({
      by: ['projectId'],
      where: inWindow,
      _count: { _all: true },
      orderBy: { _count: { projectId: 'desc' } },
      take: TOP_PROJECTS,
    }),
  ]);

  const countOf = <S extends string>(rows: { status: S; _count: { _all: number } }[], status: S) =>
    rows.find((r) => r.status === status)?._count._all ?? 0;
  const sum = (rows: { _count: { _all: number } }[]) => rows.reduce((n, r) => n + r._count._all, 0);

  // Every day of the window, with zeros where nothing happened.
  const daily: AdminDashboardDay[] = Array.from({ length: days }, (_, i) => ({
    date: dayKey(new Date(since.getTime() + i * DAY_MS)),
    signups: 0,
    projects: 0,
    succeeded: 0,
    failed: 0,
    other: 0,
  }));
  const byDate = new Map(daily.map((d) => [d.date, d]));
  for (const row of signupRows) {
    const day = byDate.get(row.day);
    if (day) day.signups = Number(row.count);
  }
  for (const row of projectRows) {
    const day = byDate.get(row.day);
    if (day) day.projects = Number(row.count);
  }
  for (const row of deploymentRows) {
    const day = byDate.get(row.day);
    if (!day) continue;
    const key =
      row.status === 'SUCCESS' ? 'succeeded' : row.status === 'FAILED' ? 'failed' : 'other';
    day[key] += Number(row.count);
  }

  const [plans, projects, failedByProject] = await Promise.all([
    prisma.plan.findMany({
      where: { id: { in: planCounts.map((p) => p.planId) } },
      select: { id: true, name: true },
    }),
    prisma.project.findMany({
      where: { id: { in: busiest.map((p) => p.projectId) } },
      select: { id: true, name: true, user: { select: { name: true, email: true } } },
    }),
    prisma.deployment.groupBy({
      by: ['projectId'],
      where: { ...inWindow, status: 'FAILED', projectId: { in: busiest.map((p) => p.projectId) } },
      _count: { _all: true },
    }),
  ]);

  const succeeded = countOf(deploymentStatuses, 'SUCCESS');
  const failed = countOf(deploymentStatuses, 'FAILED');

  return {
    days,
    since: since.toISOString(),
    users: {
      total: sum(usersByStatus),
      active: countOf(usersByStatus, 'ACTIVE'),
      suspended: countOf(usersByStatus, 'SUSPENDED'),
      new: newUsers,
      previousNew: previousUsers,
    },
    projects: {
      total: sum(projectsByStatus),
      active: countOf(projectsByStatus, 'ACTIVE'),
      disabled: countOf(projectsByStatus, 'SUSPENDED'),
      new: newProjects,
      previousNew: previousProjects,
    },
    deployments: {
      total: sum(deploymentStatuses),
      previousTotal: previousDeployments,
      succeeded,
      failed,
      inProgress: countOf(deploymentStatuses, 'PENDING') + countOf(deploymentStatuses, 'BUILDING'),
      successRate: succeeded + failed > 0 ? succeeded / (succeeded + failed) : null,
    },
    pendingReports,
    openIncidents,
    daily,
    deploymentsByStatus: deploymentStatuses
      .map((r) => ({ status: r.status, count: r._count._all }))
      .sort((a, b) => b.count - a.count),
    usersByPlan: planCounts
      .map((p) => ({
        planId: p.planId,
        plan: plans.find((plan) => plan.id === p.planId)?.name ?? `Plan #${p.planId}`,
        count: p._count._all,
      }))
      .sort((a, b) => b.count - a.count),
    topProjects: busiest.map((row) => {
      const project = projects.find((p) => p.id === row.projectId);
      return {
        id: row.projectId,
        name: project?.name ?? `Project #${row.projectId}`,
        owner: project?.user.name ?? project?.user.email ?? '—',
        deployments: row._count._all,
        failed: failedByProject.find((f) => f.projectId === row.projectId)?._count._all ?? 0,
      };
    }),
  };
};

export const AdminDashboardService = { getDashboard, windowStart };

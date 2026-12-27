import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '@/core/db';
import { badRequest, notFound } from '@/core/errors/app-error';
import { liveUsage } from '@/core/queue';
import { accountUsage, GB } from '@/core/usage';
import { assertOwnership, type IRequestUser } from '@/modules/auth';

type DoraRow = {
  deploymentFrequency: number;
  leadTimeSeconds: number | null;
  changeFailureRate: number;
  mttrSeconds: number | null;
};

const loadDoraSql = async (): Promise<string> => {
  const candidates = [
    path.resolve(process.cwd(), 'prisma/queries/dora-metrics.sql'),
    path.resolve(process.cwd(), 'backend/prisma/queries/dora-metrics.sql'),
  ];
  for (const candidate of candidates) {
    try {
      return await readFile(candidate, 'utf8');
    } catch {
      continue;
    }
  }
  throw new Error('dora-metrics.sql not found');
};

const assertProject = async (projectId: number, user: IRequestUser) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, userId: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(user, project.userId);
  return project;
};

const getDora = async (
  projectId: number,
  user: IRequestUser,
  from: Date,
  to: Date,
  environmentIds: number[],
) => {
  await assertProject(projectId, user);
  if (environmentIds.length === 0) {
    throw badRequest('environmentIds is required');
  }
  const environments = await prisma.environment.findMany({
    where: { id: { in: environmentIds }, projectId },
    select: { id: true },
  });
  if (environments.length !== environmentIds.length) {
    throw badRequest('environmentIds must belong to the project');
  }
  const sql = await loadDoraSql();
  const rows = await prisma.$queryRawUnsafe<DoraRow[]>(sql, projectId, environmentIds, from, to);
  const row = rows[0];
  return {
    deploymentFrequency: Number(row?.deploymentFrequency ?? 0),
    leadTimeSeconds: row?.leadTimeSeconds ?? null,
    changeFailureRate: Number(row?.changeFailureRate ?? 0),
    mttrSeconds: row?.mttrSeconds ?? null,
  };
};

const getUsage = async (projectId: number, user: IRequestUser, from: Date, to: Date) => {
  await assertProject(projectId, user);
  const [daily, hourly, live] = await Promise.all([
    prisma.usageDaily.findMany({
      // A date has no time, so `lt` would leave out the day that `to` is in: today.
      where: { projectId, date: { gte: from, lte: to } },
      orderBy: { date: 'asc' },
    }),
    prisma.requestStatsHourly.findMany({
      where: { projectId, hour: { gte: from, lt: to } },
      orderBy: { hour: 'asc' },
    }),
    liveUsage(projectId),
  ]);
  return {
    /** Right now, or null while nothing of the project runs. */
    live,
    daily: daily.map((row) => ({
      ...row,
      bandwidth: row.bandwidth.toString(),
      storage: row.storage.toString(),
    })),
    hourly: hourly.map((row) => ({
      ...row,
      id: row.id.toString(),
      bytes: row.bytes.toString(),
    })),
  };
};

/** What the whole account used this month, next to what its plan allows. */
const getAccountUsage = async ({ userId }: IRequestUser) => {
  const [used, user] = await Promise.all([
    accountUsage(userId),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        plan: { select: { name: true, maxProjects: true, buildMinutes: true, bandwidthGb: true } },
        _count: { select: { projects: true } },
      },
    }),
  ]);
  if (!user) throw notFound('User not found');
  const { name, maxProjects, buildMinutes, bandwidthGb } = user.plan;
  return {
    ...used,
    projects: user._count.projects,
    plan: { name, maxProjects, buildMinutes, bandwidth: bandwidthGb * GB },
  };
};

export const AnalyticsService = { getDora, getUsage, getAccountUsage };

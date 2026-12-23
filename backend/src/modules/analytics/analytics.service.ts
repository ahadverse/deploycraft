import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '@/core/db';
import { badRequest, notFound } from '@/core/errors/app-error';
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
  const daily = await prisma.usageDaily.findMany({
    where: { projectId, date: { gte: from, lt: to } },
    orderBy: { date: 'asc' },
  });
  const hourly = await prisma.requestStatsHourly.findMany({
    where: { projectId, hour: { gte: from, lt: to } },
    orderBy: { hour: 'asc' },
  });
  return {
    daily: daily.map((row) => ({
      ...row,
      bandwidth: row.bandwidth.toString(),
      cpuSeconds: row.cpuSeconds.toString(),
      storage: row.storage.toString(),
    })),
    hourly: hourly.map((row) => ({
      ...row,
      id: row.id.toString(),
      bytes: row.bytes.toString(),
    })),
  };
};

export const AnalyticsService = { getDora, getUsage };
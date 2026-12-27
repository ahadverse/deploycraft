import { prisma } from '@/core/db';
import { badRequest, notFound } from '@/core/errors/app-error';
import { assertOwnership, type IRequestUser } from '@/modules/auth';
import { isValidCronExpression } from './cron-expression';

const cronSelect = {
  id: true,
  environmentId: true,
  schedule: true,
  target: true,
  enabled: true,
  lastRunAt: true,
  lastStatus: true,
  createdAt: true,
  updatedAt: true,
} as const;

const assertEnvironment = async (environmentId: number, user: IRequestUser) => {
  const environment = await prisma.environment.findUnique({
    where: { id: environmentId },
    select: { id: true, project: { select: { userId: true } } },
  });
  if (!environment) throw notFound('Environment not found');
  assertOwnership(user, environment.project.userId);
  return environment;
};

const assertCron = async (cronId: number, user: IRequestUser) => {
  const cron = await prisma.cronJob.findUnique({
    where: { id: cronId },
    select: {
      id: true,
      environment: { select: { project: { select: { userId: true } } } },
    },
  });
  if (!cron) throw notFound('Cron job not found');
  assertOwnership(user, cron.environment.project.userId);
  return cron;
};

const assertSchedule = (schedule: string) => {
  if (!isValidCronExpression(schedule)) {
    throw badRequest('schedule must be a valid five-field cron expression');
  }
};

const listCrons = async (environmentId: number, user: IRequestUser) => {
  await assertEnvironment(environmentId, user);
  return prisma.cronJob.findMany({
    where: { environmentId },
    orderBy: { id: 'asc' },
    select: cronSelect,
  });
};

const createCron = async (
  environmentId: number,
  user: IRequestUser,
  data: { schedule: string; target: string },
) => {
  await assertEnvironment(environmentId, user);
  assertSchedule(data.schedule);
  return prisma.cronJob.create({
    data: { environmentId, schedule: data.schedule, target: data.target },
    select: cronSelect,
  });
};

const updateCron = async (
  cronId: number,
  user: IRequestUser,
  data: { schedule?: string; enabled?: boolean },
) => {
  await assertCron(cronId, user);
  if (data.schedule !== undefined) assertSchedule(data.schedule);
  return prisma.cronJob.update({
    where: { id: cronId },
    data,
    select: cronSelect,
  });
};

const deleteCron = async (cronId: number, user: IRequestUser) => {
  await assertCron(cronId, user);
  await prisma.cronJob.delete({ where: { id: cronId } });
};

const listCronRuns = async (
  cronId: number,
  user: IRequestUser,
  { page, limit }: { page: number; limit: number },
) => {
  await assertCron(cronId, user);
  const [items, total] = await Promise.all([
    prisma.cronRun.findMany({
      where: { cronJobId: cronId },
      orderBy: { startedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.cronRun.count({ where: { cronJobId: cronId } }),
  ]);
  return {
    items: items.map((run) => ({ ...run, id: run.id.toString() })),
    total,
  };
};

export const CronsService = {
  listCrons,
  createCron,
  updateCron,
  deleteCron,
  listCronRuns,
};

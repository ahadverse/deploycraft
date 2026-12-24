import { prisma } from '@/core/db';

const startOfUtcDay = (value: Date): Date =>
  new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));

const startOfUtcHour = (value: Date): Date =>
  new Date(
    Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
      value.getUTCHours(),
    ),
  );

export const runStatsRollup = async (now = new Date()) => {
  const dayStart = startOfUtcDay(now);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const hourStart = startOfUtcHour(now);
  const hourEnd = new Date(hourStart.getTime() + 60 * 60 * 1000);

  const deployments = await prisma.deployment.findMany({
    where: {
      startedAt: { not: null, gte: dayStart, lt: dayEnd },
      finishedAt: { not: null },
    },
    select: { projectId: true, startedAt: true, finishedAt: true },
  });

  const buildMinutesByProject = new Map<number, number>();
  for (const deployment of deployments) {
    if (!deployment.startedAt || !deployment.finishedAt) continue;
    const minutes = Math.max(
      0,
      Math.ceil((deployment.finishedAt.getTime() - deployment.startedAt.getTime()) / 60000),
    );
    buildMinutesByProject.set(
      deployment.projectId,
      (buildMinutesByProject.get(deployment.projectId) ?? 0) + minutes,
    );
  }

  for (const [projectId, buildMinutes] of buildMinutesByProject) {
    await prisma.usageDaily.upsert({
      where: { projectId_date: { projectId, date: dayStart } },
      create: { projectId, date: dayStart, buildMinutes },
      update: { buildMinutes },
    });
  }

  const projects = await prisma.project.findMany({ select: { id: true } });
  for (const project of projects) {
    await prisma.requestStatsHourly.upsert({
      where: { projectId_hour: { projectId: project.id, hour: hourStart } },
      create: { projectId: project.id, hour: hourStart },
      update: {},
    });
  }

  return {
    date: dayStart,
    hour: hourStart,
    hourEnd,
    projects: projects.length,
    usageRows: buildMinutesByProject.size,
  };
};
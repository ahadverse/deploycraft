import type { deploymentListQuerySchema } from '@deploycraft/shared';
import type { z } from 'zod';
import { prisma } from '@/core/db';
import { badRequest, conflict, forbidden, notFound } from '@/core/errors/app-error';
import { getCommit } from '@/core/github/app';
import { enqueueBuild, stopBuild } from '@/core/queue';
import type { DeploymentTrigger } from '@/generated/prisma/enums';
import { assertOwnership, type IRequestUser } from '@/modules/auth';

type ListQuery = z.infer<typeof deploymentListQuerySchema>;

const deploymentSelect = {
  id: true,
  projectId: true,
  environmentId: true,
  releaseId: true,
  commitSha: true,
  commitMessage: true,
  commitAuthor: true,
  commitAt: true,
  branch: true,
  prNumber: true,
  trigger: true,
  status: true,
  url: true,
  errorMessage: true,
  rollbackOfId: true,
  rollbackReason: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
} as const;

const stepSelect = {
  id: true,
  name: true,
  status: true,
  startedAt: true,
  finishedAt: true,
} as const;

const listDeployments = async (
  projectId: number,
  reqUser: IRequestUser,
  { page, limit, environment, status, branch }: ListQuery,
) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);

  const where = { projectId, environmentId: environment, status, branch };
  const [items, total] = await Promise.all([
    prisma.deployment.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: deploymentSelect,
    }),
    prisma.deployment.count({ where }),
  ]);
  return { items, total };
};

const getDeployment = async (id: number, reqUser: IRequestUser) => {
  const found = await prisma.deployment.findUnique({
    where: { id },
    select: {
      ...deploymentSelect,
      steps: { orderBy: { id: 'asc' }, select: stepSelect },
      project: { select: { userId: true } },
    },
  });
  if (!found) throw notFound('Deployment not found');
  const { project, ...deployment } = found;
  assertOwnership(reqUser, project.userId);
  return deployment;
};

interface NewDeployment {
  projectId: number;
  environmentId: number;
  branch: string;
  commitSha: string;
  commitMessage?: string | null;
  commitAuthor?: string | null;
  commitAt?: Date | null;
  trigger: DeploymentTrigger;
  triggeredById?: number | null;
}

/** Records a deployment and queues its build. Every way of deploying ends up here (T15 too). */
const queueDeployment = async (data: NewDeployment) => {
  const deployment = await prisma.deployment.create({
    data: { ...data, commitAuthor: data.commitAuthor?.slice(0, 255) },
    select: deploymentSelect,
  });
  try {
    await enqueueBuild(deployment.id);
  } catch (error) {
    // Without a job it would stay "pending" for ever.
    await prisma.deployment.update({
      where: { id: deployment.id },
      data: { status: 'FAILED', errorMessage: 'The build could not be queued' },
    });
    throw error;
  }
  return deployment;
};

const createManualDeployment = async (
  projectId: number,
  reqUser: IRequestUser,
  { environmentId, commitSha }: { environmentId: number; commitSha?: string },
) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true, status: true, repoFullName: true, user: { select: { status: true } } },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);
  if (project.user.status === 'SUSPENDED') throw forbidden('Account is suspended');
  if (project.status === 'SUSPENDED') throw forbidden('Project is suspended');

  const environment = await prisma.environment.findFirst({
    where: { id: environmentId, projectId },
    select: { branch: true },
  });
  if (!environment) throw notFound('Environment not found');

  const commit = await getCommit(project.repoFullName, commitSha ?? environment.branch);
  if (!commit) {
    throw badRequest(
      commitSha
        ? `Commit ${commitSha} is not in the repository`
        : `Branch "${environment.branch}" is not in the repository`,
    );
  }

  return queueDeployment({
    projectId,
    environmentId,
    branch: environment.branch,
    commitSha: commit.sha,
    commitMessage: commit.message,
    commitAuthor: commit.author,
    commitAt: commit.committedAt,
    trigger: 'MANUAL',
    triggeredById: reqUser.userId,
  });
};

/** T12: stops a waiting or running build. The route for it comes with T32. */
const cancelDeployment = async (id: number, reqUser: IRequestUser) => {
  await getDeployment(id, reqUser);
  const { count } = await prisma.deployment.updateMany({
    where: { id, status: { in: ['PENDING', 'BUILDING'] } },
    data: { status: 'CANCELLED', finishedAt: new Date() },
  });
  if (count === 0) throw conflict('This deployment has already finished');
  // The worker also checks the status, so a lost signal cannot put a cancelled build live.
  await stopBuild(id);
};

export const DeploymentService = {
  listDeployments,
  getDeployment,
  queueDeployment,
  createManualDeployment,
  cancelDeployment,
};

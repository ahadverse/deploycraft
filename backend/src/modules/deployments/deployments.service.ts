import type { deploymentListQuerySchema } from '@deploycraft/shared';
import type { z } from 'zod';
import { prisma } from '@/core/db';
import { badRequest, conflict, forbidden, notFound } from '@/core/errors/app-error';
import { getCommit } from '@/core/github/app';
import { enqueueBuild, stopBuild } from '@/core/queue';
import { ownDomain, shownUrl } from '@/core/site';
import type { DeploymentStatus, DeploymentTrigger } from '@/generated/prisma/enums';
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
  { page, limit, environment, status, branch, trigger }: ListQuery,
) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);

  const where = { projectId, environmentId: environment, status, branch, trigger };
  const [rows, total] = await Promise.all([
    prisma.deployment.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: { ...deploymentSelect, environment: { select: { domains: ownDomain } } },
    }),
    prisma.deployment.count({ where }),
  ]);
  const items = rows.map(({ environment: { domains }, ...deployment }) => ({
    ...deployment,
    url: shownUrl(domains, deployment.url),
  }));
  return { items, total };
};

const getDeployment = async (id: number, reqUser: IRequestUser) => {
  const found = await prisma.deployment.findUnique({
    where: { id },
    select: {
      ...deploymentSelect,
      steps: { orderBy: { id: 'asc' }, select: stepSelect },
      project: { select: { userId: true, name: true } },
      environment: { select: { name: true, currentDeploymentId: true, domains: ownDomain } },
      imageRef: true,
    },
  });
  if (!found) throw notFound('Deployment not found');
  assertOwnership(reqUser, found.project.userId);
  const {
    project: { name: projectName },
    environment: { domains, ...environment },
    imageRef,
    ...deployment
  } = found;
  return {
    ...deployment,
    url: shownUrl(domains, deployment.url),
    environment,
    projectName,
    hasImage: Boolean(imageRef),
  };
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
  prNumber?: number | null;
  /** A rollback starts this image again instead of building. */
  imageRef?: string | null;
  rollbackOfId?: number | null;
  rollbackReason?: string | null;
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

// T32: actions on an existing deployment.
const RUNNING: DeploymentStatus[] = ['PENDING', 'BUILDING'];

/** The deployment, after the owner and suspension checks every action needs. */
const loadForAction = async (id: number, reqUser: IRequestUser) => {
  const found = await prisma.deployment.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      environmentId: true,
      branch: true,
      commitSha: true,
      commitMessage: true,
      commitAuthor: true,
      commitAt: true,
      prNumber: true,
      status: true,
      imageRef: true,
      project: { select: { userId: true, status: true, user: { select: { status: true } } } },
      environment: { select: { currentDeploymentId: true } },
    },
  });
  if (!found) throw notFound('Deployment not found');
  assertOwnership(reqUser, found.project.userId);
  if (found.project.user.status === 'SUSPENDED') throw forbidden('Account is suspended');
  if (found.project.status === 'SUSPENDED') throw forbidden('Project is suspended');
  return found;
};

const sameCommit = (source: Awaited<ReturnType<typeof loadForAction>>) => ({
  projectId: source.projectId,
  environmentId: source.environmentId,
  branch: source.branch,
  commitSha: source.commitSha,
  commitMessage: source.commitMessage,
  commitAuthor: source.commitAuthor,
  commitAt: source.commitAt,
  prNumber: source.prNumber,
});

/** Only a failed or cancelled deployment: builds the same commit again. */
const retryDeployment = async (id: number, reqUser: IRequestUser) => {
  const source = await loadForAction(id, reqUser);
  if (source.status !== 'FAILED' && source.status !== 'CANCELLED') {
    throw conflict('Only a failed or cancelled deployment can be retried');
  }
  return queueDeployment({
    ...sameCommit(source),
    trigger: 'MANUAL',
    triggeredById: reqUser.userId,
  });
};

/** A fresh build of the same commit. */
const redeployDeployment = async (id: number, reqUser: IRequestUser) => {
  const source = await loadForAction(id, reqUser);
  if (RUNNING.includes(source.status)) throw conflict('This deployment is still running');
  return queueDeployment({
    ...sameCommit(source),
    trigger: 'REDEPLOY',
    triggeredById: reqUser.userId,
  });
};

/**
 * Puts an earlier successful deployment (`id`) back live: a new ROLLBACK deployment starts its
 * image again, and the one it replaces becomes ROLLED_BACK once traffic has moved.
 */
const rollbackDeployment = async (id: number, reqUser: IRequestUser, reason: string) => {
  const target = await loadForAction(id, reqUser);
  const liveId = target.environment.currentDeploymentId;
  if (target.status !== 'SUCCESS' || !target.imageRef) {
    throw conflict('Only a successful deployment with a kept image can be rolled back to');
  }
  if (liveId === target.id) throw conflict('This deployment is already live');
  if (!liveId) throw conflict('The environment has no live deployment to replace');

  const running = await prisma.deployment.count({
    where: { environmentId: target.environmentId, status: { in: RUNNING } },
  });
  if (running > 0) throw conflict('Wait for the running deployment of this environment to finish');

  return queueDeployment({
    ...sameCommit(target),
    trigger: 'ROLLBACK',
    triggeredById: reqUser.userId,
    imageRef: target.imageRef,
    rollbackOfId: liveId,
    rollbackReason: reason,
  });
};

/** T12: stops a waiting or running build. */
const cancelDeployment = async (id: number, reqUser: IRequestUser) => {
  await getDeployment(id, reqUser);
  // Answers the current row, so the page can show the new status.
  const { count } = await prisma.deployment.updateMany({
    where: { id, status: { in: ['PENDING', 'BUILDING'] } },
    data: { status: 'CANCELLED', finishedAt: new Date() },
  });
  if (count === 0) throw conflict('This deployment has already finished');
  // The worker also checks the status, so a lost signal cannot put a cancelled build live.
  await stopBuild(id);
  return getDeployment(id, reqUser);
};

export const DeploymentService = {
  listDeployments,
  getDeployment,
  queueDeployment,
  createManualDeployment,
  cancelDeployment,
  retryDeployment,
  redeployDeployment,
  rollbackDeployment,
};

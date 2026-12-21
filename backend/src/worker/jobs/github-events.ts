import { GITHUB_EVENTS_QUEUE, type GithubEventJob } from '@deploycraft/shared';
import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { enqueueDeploymentBuild } from '@/core/queue';
import { logger } from '@/core/logger';

type PushJob = Extract<GithubEventJob, { type: 'push' }>;
type PrJob = Extract<GithubEventJob, { type: 'pull_request' }>;

async function handlePush(job: PushJob): Promise<void> {
  const project = await prisma.project.findFirst({
    where: { repoFullName: job.repoFullName },
    select: { id: true },
  });
  if (!project) {
    logger.info(`No project for repo ${job.repoFullName}, skipping push ${job.deliveryId}`);
    return;
  }

  const env = await prisma.environment.findFirst({
    where: { projectId: project.id, branch: job.branch },
    select: { id: true },
  });
  if (!env) {
    logger.info(`No environment for branch "${job.branch}" in project ${project.id}`);
    return;
  }

  const deployment = await prisma.deployment.create({
    data: {
      projectId: project.id,
      environmentId: env.id,
      commitSha: job.commitSha,
      commitMessage: job.commitMessage,
      commitAuthor: job.commitAuthor,
      commitAt: job.commitAt ? new Date(job.commitAt) : null,
      branch: job.branch,
      trigger: 'PUSH',
      status: 'PENDING',
    },
    select: { id: true },
  });

  await enqueueDeploymentBuild(deployment.id);

  logger.info(
    `Created deployment ${deployment.id} for ${job.repoFullName}@${job.commitSha.slice(0, 7)} (env=${env.id})`,
  );
}

async function handlePullRequest(job: PrJob): Promise<void> {
  if (job.fromFork) {
    logger.info(`Skipping PR from fork ${job.repoFullName}#${job.prNumber}`);
    return;
  }
  if (job.action === 'closed') {
    logger.info(`Skipping closed PR ${job.repoFullName}#${job.prNumber}`);
    return;
  }

  const project = await prisma.project.findFirst({
    where: { repoFullName: job.repoFullName },
    select: { id: true },
  });
  if (!project) {
    logger.info(`No project for repo ${job.repoFullName}, skipping PR`);
    return;
  }

  const envName = `pr-${job.prNumber}`;
  const env = await prisma.environment.upsert({
    where: { projectId_name: { projectId: project.id, name: envName } },
    update: { branch: job.branch },
    create: { projectId: project.id, name: envName, branch: job.branch },
    select: { id: true },
  });

  const deployment = await prisma.deployment.create({
    data: {
      projectId: project.id,
      environmentId: env.id,
      commitSha: job.commitSha,
      commitMessage: job.title,
      branch: job.branch,
      prNumber: job.prNumber,
      trigger: 'PR',
      status: 'PENDING',
    },
    select: { id: true },
  });

  await enqueueDeploymentBuild(deployment.id);

  logger.info(
    `Created PR deployment ${deployment.id} for ${job.repoFullName}#${job.prNumber} (env=${env.id})`,
  );
}

export function startGithubEventsWorker(): Worker<GithubEventJob> {
  const connection = new Redis(config.REDIS_URL, {
    maxRetriesPerRequest: null,
  });

  const worker = new Worker<GithubEventJob>(
    GITHUB_EVENTS_QUEUE,
    async (job) => {
      logger.info(`Processing ${job.data.type} delivery ${job.data.deliveryId}`);
      if (job.data.type === 'push') {
        await handlePush(job.data);
      } else {
        await handlePullRequest(job.data);
      }
    },
    { connection },
  );

  worker.on('completed', (job) => logger.info(`Done: ${job.id}`));
  worker.on('failed', (job, err) => logger.error(`Failed ${job?.id}: ${err.message}`));

  return worker;
}

import { DEPLOYMENT_BUILD_QUEUE, type DeploymentBuildJob } from '@deploycraft/shared';
import { Worker, type Job } from 'bullmq';
import { spawn } from 'node:child_process';
import { access, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { join, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { Redis } from 'ioredis';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { createSecretMasker } from '@/core/secret-mask';
import { getInstallationToken, getRepoInstallationId } from '@/core/github/app';
import { logger } from '@/core/logger';
import { prepareBuildEnv } from '@/worker/core';
import { createBuildLogPipeline } from '@/worker/core/build-log-pipeline';
import { runDeploymentContainer } from '@/worker/jobs/deploy';

const BUILD_TIMEOUT_MS = 30 * 60 * 1_000;

function isInside(parent: string, candidate: string): boolean {
  const path = relative(parent, candidate);
  return path === '' || (!path.startsWith(`..${sep}`) && path !== '..' && !path.startsWith(sep));
}

async function getBuildContext(repositoryPath: string, rootDirectory: string | null) {
  const repository = await realpath(repositoryPath);
  const requested = resolve(repository, rootDirectory?.trim() || '.');
  const context = await realpath(requested);
  if (!isInside(repository, context)) throw new Error('Project root directory escapes the checkout');

  let dockerfilePath: string | undefined;
  try {
    dockerfilePath = await realpath(join(context, 'Dockerfile'));
    if (!isInside(context, dockerfilePath)) {
      throw new Error('Dockerfile symlink escapes the build context');
    }
    await access(dockerfilePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    dockerfilePath = undefined;
  }

  return { context, dockerfilePath };
}

function processEnvironment(values: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const inherited: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    DOCKER_HOST: process.env.DOCKER_HOST,
    DOCKER_TLS_VERIFY: process.env.DOCKER_TLS_VERIFY,
    DOCKER_CERT_PATH: process.env.DOCKER_CERT_PATH,
    DOCKER_CONFIG: process.env.DOCKER_CONFIG,
    DOCKER_BUILDKIT: '1',
  };
  return Object.fromEntries(
    Object.entries({ ...values, ...inherited }).filter((entry): entry is [string, string] =>
      entry[1] !== undefined,
    ),
  );
}

async function runCommand(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  deploymentId: number,
  mask: (line: string) => string,
  nextSequence: { value: number },
): Promise<void> {
  logger.info({ deploymentId, command }, 'Starting build command');
  const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const logs = createBuildLogPipeline(deploymentId, nextSequence.value, mask);
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    child.kill('SIGTERM');
    const forceKill = setTimeout(() => child.kill('SIGKILL'), 5_000);
    forceKill.unref();
  }, BUILD_TIMEOUT_MS);
  timeout.unref();

  const appendLines = (stream: NodeJS.ReadableStream) => {
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    lines.on('line', (rawLine) => {
      const line = mask(rawLine);
      logger.info({ deploymentId }, line);
      logs.append(rawLine);
    });
  };
  if (child.stdout) appendLines(child.stdout);
  if (child.stderr) appendLines(child.stderr);

  try {
    const exit = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
      (resolveExit, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolveExit({ code, signal }));
      },
    );
    if (timedOut) throw new Error(`${command} exceeded the 30 minute build limit`);
    if (exit.code !== 0) {
      throw new Error(
        `${command} exited ${exit.code === null ? `after ${exit.signal ?? 'a signal'}` : `with code ${exit.code}`}`,
      );
    }
  } finally {
    clearTimeout(timeout);
    await logs.flush();
    nextSequence.value = logs.nextSequence;
  }
}

async function checkoutCommit(
  repositoryPath: string,
  repoFullName: string,
  commitSha: string,
  token: string,
  deploymentId: number,
  mask: (line: string) => string,
  nextSequence: { value: number },
) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoFullName)) {
    throw new Error('Repository name is invalid');
  }
  if (!/^[0-9a-f]{40}$/i.test(commitSha)) throw new Error('Deployment commit SHA is invalid');

  const askPass = join(repositoryPath, '.github-askpass');
  await writeFile(
    askPass,
    '#!/bin/sh\ncase "$1" in *Username*) printf "%s\\n" x-access-token ;; *Password*) printf "%s\\n" "$DEPLOYCRAFT_GITHUB_TOKEN" ;; *) exit 1 ;; esac\n',
    { mode: 0o700 },
  );
  try {
    const gitEnv = processEnvironment({
      GIT_ASKPASS: askPass,
      GIT_TERMINAL_PROMPT: '0',
      DEPLOYCRAFT_GITHUB_TOKEN: token,
    });
    const repoUrl = `https://github.com/${repoFullName}.git`;

    await runCommand(
      'git',
      ['init', '--quiet'],
      repositoryPath,
      gitEnv,
      deploymentId,
      mask,
      nextSequence,
    );
    await runCommand(
      'git',
      ['remote', 'add', 'origin', repoUrl],
      repositoryPath,
      gitEnv,
      deploymentId,
      mask,
      nextSequence,
    );
    await runCommand(
      'git',
      ['fetch', '--no-tags', '--depth=1', 'origin', commitSha],
      repositoryPath,
      gitEnv,
      deploymentId,
      mask,
      nextSequence,
    );
    await runCommand(
      'git',
      ['checkout', '--quiet', '--detach', 'FETCH_HEAD'],
      repositoryPath,
      gitEnv,
      deploymentId,
      mask,
      nextSequence,
    );
  } finally {
    await rm(askPass, { force: true });
  }
}

async function markStep(deploymentId: number, stepId: number, status: 'SUCCESS' | 'FAILED') {
  await prisma.deploymentStep.update({
    where: { id: stepId },
    data: { status, finishedAt: new Date() },
  });
  if (status === 'FAILED') logger.warn({ deploymentId }, 'Deployment build step failed');
}

async function buildDeployment(job: Job<DeploymentBuildJob>): Promise<void> {
  const { deploymentId } = job.data;
  const deployment = await prisma.deployment.findUnique({
    where: { id: deploymentId },
    include: {
      project: {
        select: {
          id: true,
          userId: true,
          slug: true,
          repoFullName: true,
          rootDirectory: true,
          installCommand: true,
          buildCommand: true,
          nodeVersion: true,
        },
      },
      environment: { include: { envVars: true } },
    },
  });
  if (!deployment) throw new Error(`Deployment ${deploymentId} was not found`);
  if (deployment.projectId !== deployment.environment.projectId) {
    throw new Error('Deployment project and environment do not match');
  }
  if (deployment.status === 'CANCELLED') return;

  await prisma.deployment.update({
    where: { id: deploymentId },
    data: { status: 'BUILDING', startedAt: new Date(), finishedAt: null, errorMessage: null },
  });
  const previousLog = await prisma.buildLog.aggregate({ where: { deploymentId }, _max: { seq: true } });
  const nextSequence = { value: (previousLog._max.seq ?? 0) + 1 };
  let mask = (line: string) => line;
  let repositoryPath: string | undefined;
  let activeStepId: number | undefined;

  try {
    const { env: buildEnv, mask: maskEnv } = prepareBuildEnv(deployment.environment.envVars);
    const githubInstallationId = await getRepoInstallationId(deployment.project.repoFullName);
    const githubToken = await getInstallationToken(githubInstallationId);
    mask = createSecretMasker([
      githubToken,
      ...deployment.environment.envVars
        .filter((envVar) => envVar.isSecret)
        .map((envVar) => buildEnv[envVar.key] ?? ''),
    ]);
    repositoryPath = await mkdtemp(join(tmpdir(), 'deploycraft-build-'));

    const cloneStep = await prisma.deploymentStep.create({
      data: { deploymentId, name: 'CLONE', status: 'RUNNING', startedAt: new Date() },
      select: { id: true },
    });
    activeStepId = cloneStep.id;
    await checkoutCommit(
      repositoryPath,
      deployment.project.repoFullName,
      deployment.commitSha,
      githubToken,
      deploymentId,
      mask,
      nextSequence,
    );
    await markStep(deploymentId, cloneStep.id, 'SUCCESS');
    activeStepId = undefined;

    const { context, dockerfilePath } = await getBuildContext(
      repositoryPath,
      deployment.project.rootDirectory,
    );
    const imageRef = `deploycraft/project-${deployment.project.id}:deployment-${deploymentId}`;
    const noCache = deployment.trigger === 'ENV_CHANGE';
    const buildStep = await prisma.deploymentStep.create({
      data: { deploymentId, name: 'BUILD', status: 'RUNNING', startedAt: new Date() },
      select: { id: true },
    });
    activeStepId = buildStep.id;
    logger.info({ deploymentId, noCache }, 'Building deployment image');

    if (dockerfilePath) {
      await runCommand(
        'docker',
        [
          'build',
          ...(noCache ? ['--no-cache'] : []),
          '--file',
          dockerfilePath,
          '--tag',
          imageRef,
          context,
        ],
        context,
        processEnvironment({}),
        deploymentId,
        mask,
        nextSequence,
      );
    } else {
      const nixpacksArgs = ['build', context, '--name', imageRef];
      if (noCache) nixpacksArgs.push('--no-cache');
      if (deployment.project.installCommand) {
        nixpacksArgs.push('--install-cmd', deployment.project.installCommand);
      }
      if (deployment.project.buildCommand) {
        nixpacksArgs.push('--build-cmd', deployment.project.buildCommand);
      }
      const envKeys = Object.keys(buildEnv);
      if (envKeys.length > 0) nixpacksArgs.push('--env', ...envKeys);
      await runCommand(
        'nixpacks',
        nixpacksArgs,
        context,
        processEnvironment({
          ...buildEnv,
          ...(deployment.project.nodeVersion
            ? { NIXPACKS_NODE_VERSION: deployment.project.nodeVersion }
            : {}),
        }),
        deploymentId,
        maskEnv,
        nextSequence,
      );
    }

    await prisma.deployment.update({ where: { id: deploymentId }, data: { imageRef } });
    await markStep(deploymentId, buildStep.id, 'SUCCESS');
    activeStepId = undefined;
    await runDeploymentContainer({
      deploymentId,
      projectId: deployment.project.id,
      userId: deployment.project.userId,
      projectSlug: deployment.project.slug,
      environmentId: deployment.environment.id,
      imageRef,
      environment: buildEnv,
    });
    logger.info({ deploymentId, imageRef }, 'Deployment image built');
  } catch (error) {
    if (activeStepId !== undefined) await markStep(deploymentId, activeStepId, 'FAILED');
    const message = mask(error instanceof Error ? error.message : String(error));
    await prisma.deployment.update({
      where: { id: deploymentId },
      data: { status: 'FAILED', errorMessage: message, finishedAt: new Date() },
    });
    await prisma.environment.update({
      where: { id: deployment.environmentId },
      data: { status: deployment.environment.currentDeploymentId ? 'HEALTHY' : 'DOWN' },
    });
    logger.error({ deploymentId }, message);
    throw error;
  } finally {
    if (repositoryPath) await rm(repositoryPath, { recursive: true, force: true });
  }
}

export function startBuildWorker(): Worker<DeploymentBuildJob> {
  const connection = new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });
  const worker = new Worker<DeploymentBuildJob>(DEPLOYMENT_BUILD_QUEUE, buildDeployment, {
    connection,
    concurrency: 2,
  });

  worker.on('completed', (job) => logger.info(`Build complete: deployment ${job.data.deploymentId}`));
  worker.on('failed', (job, error) => {
    logger.error(`Build failed: deployment ${job?.data.deploymentId}: ${error.message}`);
  });
  return worker;
}

import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import { createSecretMasker } from '@/core/secret-mask';
import { addUsage, planLimitReached } from '@/core/usage';
import { notifyUser } from '@/modules/notifications/notifications.sender';
import {
  createReporter,
  prepareBuildEnv,
  pushImage,
  withHint,
  type Publish,
  type Reporter,
  type Run,
} from '@/worker/core';
import { goLive, Superseded } from '../deploy';
import { fetchSource, inspectProject, projectFolder, refuseMalware } from './source';
import { BuildError, envFile, planBuild } from './static';

export const BUILD_TIMEOUT_MS = 10 * 60 * 1000;

export interface BuildDeps {
  run: Run;
  publish: Publish;
  /** A GitHub token that can read the repository. */
  getToken: (repoFullName: string) => Promise<string>;
}

const load = (deploymentId: number) =>
  prisma.deployment.findUnique({
    where: { id: deploymentId },
    include: {
      project: { include: { user: { select: { status: true, plan: true } } } },
      environment: { include: { envVars: true } },
    },
  });
type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

/** Stopped before anything was built, so it takes no build time from the plan. */
class NotAllowed extends BuildError {}

/** clone → build → push → live, in the empty folder `dir`. Returns the image and the site's URL. */
async function pipeline(
  deployment: Loaded,
  dir: string,
  deps: BuildDeps,
  reporter: Reporter,
  signal: AbortSignal,
) {
  const { project, environment } = deployment;
  const { run } = deps;
  if (project.user.status === 'SUSPENDED') throw new NotAllowed('The account is suspended');
  if (project.status === 'SUSPENDED') throw new NotAllowed('The project is suspended');

  const buildEnv = prepareBuildEnv(environment.envVars);
  reporter.addMask(buildEnv.mask);
  const envContent = envFile(buildEnv.env);

  const release = {
    deploymentId: deployment.id,
    userId: project.userId,
    projectId: project.id,
    environmentId: environment.id,
    slug: project.slug,
    environmentName: environment.name,
    env: envContent,
  };

  // T32: a rollback runs an image that was built and pushed before; nothing to build.
  if (deployment.trigger === 'ROLLBACK' && deployment.imageRef) {
    const image = deployment.imageRef;
    for (const name of ['CLONE', 'INSTALL', 'BUILD', 'PUSH'] as const) await reporter.skip(name);
    reporter.log(`Rolling back: starting the earlier image ${image}`);
    const url = await goLive({ ...release, image }, { run: deps.run, reporter, signal });
    return { image, url };
  }

  const limit = await planLimitReached(project.userId, project.user.plan);
  if (limit) throw new NotAllowed(limit);

  const options = { signal, onLine: (line: string) => reporter.log(line) };
  const clone = join(dir, 'source');
  // Separate folders: everything in `meta` can be copied into the image, the env file must not.
  const meta = join(dir, 'meta');
  const secrets = join(dir, 'secrets');
  await Promise.all([clone, meta, secrets].map((path) => mkdir(path)));

  await reporter.step('CLONE', async () => {
    const token = await deps.getToken(project.repoFullName);
    reporter.addMask(
      createSecretMasker([token, Buffer.from(`x-access-token:${token}`).toString('base64')]),
    );
    const { repoFullName } = project;
    await fetchSource(
      { repoFullName, commitSha: deployment.commitSha, token, dir: clone },
      run,
      options,
    );
  });

  const folder = await projectFolder(clone, project.rootDirectory);
  await refuseMalware(clone);
  if (folder !== clone) await refuseMalware(folder);
  const name = `project-${project.id}`;
  const plan = planBuild(project, await inspectProject(folder), name);
  reporter.log(
    `Detected ${plan.framework ?? (plan.compiles ? 'a Node project' : 'plain files')}: ${
      plan.kind === 'server' ? 'runs as a Node server' : 'served as static files'
    }`,
  );
  // The Projects page shows it. It may have changed since the project was added.
  if (plan.framework && plan.framework !== project.framework) {
    await prisma.project.update({
      where: { id: project.id },
      data: { framework: plan.framework },
    });
  }
  const image = `${config.REGISTRY_URL}/${name}:${deployment.id}`;

  await writeFile(join(secrets, 'buildenv'), envContent, { mode: 0o600 });
  await writeFile(join(meta, 'Dockerfile'), plan.dockerfile);
  // Used instead of the repo's own .dockerignore.
  await writeFile(join(meta, 'Dockerfile.dockerignore'), '**/node_modules\n**/.git\n');
  for (const [file, content] of Object.entries(plan.files)) {
    await writeFile(join(meta, file), content);
  }

  // A secret's content is not part of Docker's cache key: this makes a changed variable rebuild.
  const cacheKey = createHash('sha256').update(envContent).digest('hex');
  const dockerBuild = (...extra: string[]) =>
    run(
      'docker',
      [
        'build',
        '--progress=plain',
        '--file',
        join(meta, 'Dockerfile'),
        '--build-context',
        `deploycraft=${meta}`,
        ...(plan.compiles
          ? [
              '--build-arg',
              `CACHE_ID=${cacheKey}`,
              '--secret',
              `id=buildenv,src=${join(secrets, 'buildenv')}`,
            ]
          : []),
        ...extra,
        folder,
      ],
      { ...options, env: { DOCKER_BUILDKIT: '1' } },
    );

  if (plan.compiles) {
    await reporter.step('INSTALL', () => dockerBuild('--target', `${name}-install`));
  } else {
    await reporter.skip('INSTALL');
  }
  // With no commands to run this only copies the files into the image.
  await reporter.step('BUILD', () => dockerBuild('--tag', image));
  await reporter.step('PUSH', () => {
    reporter.log('Saving the image in the private registry on this server, for rollbacks');
    return pushImage(image, run, options);
  });

  const url = await goLive({ ...release, image }, { run, reporter, signal });
  reporter.log(`Your site is live: ${url}`);
  return { image, url };
}

/** A command that failed only has an exit code: the cause is what it printed. */
function why(message: string, cause: string | null): string {
  if (!cause) return message;
  if (/exited with code \d+$/.test(message)) return withHint(cause);
  return message.startsWith('The app did not start')
    ? `The app did not start: ${withHint(cause)}`
    : message;
}

function failure(error: unknown, signal: AbortSignal, reporter: Reporter) {
  if (error instanceof Superseded) return { status: 'CANCELLED' as const, message: error.message };
  if (signal.aborted) {
    return (signal.reason as Error | undefined)?.name === 'TimeoutError'
      ? { status: 'FAILED' as const, message: 'The build took longer than 10 minutes' }
      : { status: 'CANCELLED' as const, message: null };
  }
  const reason = why(error instanceof Error ? error.message : String(error), reporter.cause());
  // Only build errors are written for the user; the log tail shows what a command said.
  const tail = reporter.tail();
  return { status: 'FAILED' as const, message: tail ? `${reason}\n\n${tail}` : reason };
}

/** Runs one queued deployment. A failed build is a result, recorded on the row, not an error. */
export async function buildDeployment(
  deploymentId: number,
  deps: BuildDeps,
  cancel: AbortSignal,
  timeoutMs = BUILD_TIMEOUT_MS,
): Promise<void> {
  // BUILDING too: the job comes back when a worker died halfway.
  const claimed = await prisma.deployment.updateMany({
    where: { id: deploymentId, status: { in: ['PENDING', 'BUILDING'] } },
    data: { status: 'BUILDING', startedAt: new Date(), finishedAt: null, errorMessage: null },
  });
  if (claimed.count === 0) return;
  const deployment = await load(deploymentId);
  if (!deployment) return;
  // A job that comes back after a worker died starts its steps and log again.
  await prisma.deploymentStep.deleteMany({ where: { deploymentId } });
  await prisma.buildLog.deleteMany({ where: { deploymentId } });

  const reporter = createReporter(deploymentId, deps.publish);
  reporter.status('BUILDING');
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(timeoutMs)]);
  const dir = await mkdtemp(join(tmpdir(), 'deploycraft-'));

  // Only a row that is still building changes: a cancelled one stays cancelled.
  const finish = (data: { status: 'SUCCESS' | 'FAILED' | 'CANCELLED' } & Record<string, unknown>) =>
    prisma.deployment.updateMany({
      where: { id: deploymentId, status: 'BUILDING' },
      data: { ...data, finishedAt: new Date() },
    });

  const startedAt = Date.now();
  let built = deployment.trigger !== 'ROLLBACK';
  try {
    const { image, url } = await pipeline(deployment, dir, deps, reporter, signal);
    // The whole log is saved before the row says "finished" (a live viewer relies on it).
    await reporter.drain();
    await finish({ status: 'SUCCESS', imageRef: image, url });
    // The deployment a rollback replaced is no longer live.
    if (deployment.trigger === 'ROLLBACK' && deployment.rollbackOfId) {
      await prisma.deployment.updateMany({
        where: { id: deployment.rollbackOfId, status: 'SUCCESS' },
        data: { status: 'ROLLED_BACK' },
      });
    }
    reporter.status('SUCCESS', url);
  } catch (error) {
    if (error instanceof NotAllowed) built = false;
    const { status, message } = failure(error, signal, reporter);
    logger.warn(`Deployment ${deploymentId} ${status}: ${(error as Error).message}`);
    await reporter.drain();
    const { count } = await finish({ status, errorMessage: message });
    // Nothing changed: it was cancelled from outside while the build went on.
    if (count === 0) reporter.status('CANCELLED');
    else reporter.status(status, null, message);
    // M8.5: the project owner hears about a failed build.
    if (count > 0 && status === 'FAILED') {
      void notifyUser(deployment.project.userId, 'DEPLOY_FAILED', {
        title: `Deployment failed: ${deployment.project.name} (${deployment.environment.name})`,
        text: `${deployment.branch} @ ${deployment.commitSha.slice(0, 7)}\n${message.split('\n')[0]}`,
        url: `${config.FRONTEND_URL}/deployments/${deployment.id}`,
      });
    }
  } finally {
    // T54: a started minute counts whole, however the build ended.
    if (built) {
      const { id: projectId, userId } = deployment.project;
      const buildMinutes = Math.max(1, Math.ceil((Date.now() - startedAt) / 60_000));
      await addUsage({ userId, projectId, at: new Date(startedAt), buildMinutes }).catch(
        (error: Error) => logger.error(`Build time not counted: ${error.message}`),
      );
    }
    await reporter.drain();
    await rm(dir, { recursive: true, force: true }).catch((error: Error) =>
      logger.warn(`Temporary folder not removed: ${error.message}`),
    );
  }
}

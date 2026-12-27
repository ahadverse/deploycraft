import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import {
  SANDBOX_LIMITS,
  setRoute,
  siteHost,
  siteUrl,
  type Reporter,
  type Run,
} from '@/worker/core';
import { syncDomainRoutes } from '../caddy-sync/domains';
import { syncSiteAddresses } from '../caddy-sync/routes';
import { HEALTH_PATH, SITE_PORT } from '../build/static';

// T13: puts a built image online: a static site, or a Node server (T23).

// A server may need a while to start; a static site answers at once.
const HEALTH_TRIES = 60;
const HEALTH_WAIT_MS = 1_000;

/** A newer deployment of the same environment got there first. */
export class Superseded extends Error {}

export interface Release {
  deploymentId: number;
  userId: number;
  projectId: number;
  environmentId: number;
  slug: string;
  environmentName: string;
  image: string;
  /** The project's variables as an env file, for a server to load when it starts. */
  env: string;
}

// Two builds of one environment can finish together: they take turns switching traffic.
const locks = new Map<number, Promise<unknown>>();
function inTurn<T>(environmentId: number, work: () => Promise<T>): Promise<T> {
  const result = (locks.get(environmentId) ?? Promise.resolve()).then(work, work);
  locks.set(
    environmentId,
    result.catch(() => {}),
  );
  return result;
}

// Asked from inside the container: the worker may have no route to the apps network. A static
// site has the health page. A server only has to answer: its own "/" may be a redirect or a 404.
const PROBE = `wget -q -O /dev/null http://127.0.0.1:${SITE_PORT}${HEALTH_PATH} || { [ -f /deploycraft/start.sh ] && nc -z 127.0.0.1 ${SITE_PORT}; }`;

async function waitUntilHealthy(container: string, run: Run, signal: AbortSignal) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await run('docker', ['exec', container, 'sh', '-c', PROBE], { signal });
      return;
    } catch (error) {
      if (signal.aborted) throw error;
      if (attempt === HEALTH_TRIES) {
        throw new Error(
          'The app did not start: nothing answered on the port in the PORT variable',
          { cause: error },
        );
      }
      await sleep(HEALTH_WAIT_MS, undefined, { signal });
    }
  }
}

/** Removes the environment's containers from deployments older than this one. */
async function removeOlder(release: Release, run: Run) {
  const names: string[] = [];
  await run(
    'docker',
    [
      'ps',
      '--all',
      '--filter',
      `label=deploycraft.environment=${release.environmentId}`,
      '--format',
      '{{.Names}}',
    ],
    { onLine: (name) => names.push(name) },
  );
  // A newer one may still be starting: leave it alone.
  const older = names.filter((name) => Number(/-d(\d+)$/.exec(name)?.[1]) < release.deploymentId);
  if (older.length > 0) await run('docker', ['rm', '--force', ...older]);
}

/** Starts the image and moves the environment's traffic to it. The old one stays up until then. */
export async function goLive(
  release: Release,
  { run, reporter, signal }: { run: Run; reporter: Reporter; signal: AbortSignal },
): Promise<string> {
  const { deploymentId, userId, projectId, environmentId } = release;
  const container = `dc-p${projectId}-e${environmentId}-d${deploymentId}`;
  const host = siteHost(release.slug, release.environmentName);
  const remove = () => run('docker', ['rm', '--force', container]).catch(() => {});

  try {
    await reporter.step('START', async () => {
      // Left over when the worker died and the job is run again.
      await remove();
      const dir = await mkdtemp(join(tmpdir(), 'deploycraft-env-'));
      const envPath = join(dir, 'env');
      const encoded = Buffer.from(release.env).toString('base64');
      await writeFile(envPath, `DEPLOYCRAFT_ENV=${encoded}\n`, { mode: 0o600 });
      await run(
        'docker',
        [
          'run',
          '--detach',
          '--name',
          container,
          '--network',
          config.APPS_NETWORK,
          '--restart',
          'unless-stopped',
          '--memory',
          SANDBOX_LIMITS.memory,
          '--cpus',
          '1',
          '--pids-limit',
          '256',
          '--cap-drop',
          'ALL',
          // Caddy's binary refuses to start without it, although it listens on 8080.
          '--cap-add',
          'NET_BIND_SERVICE',
          '--security-opt',
          'no-new-privileges:true',
          '--env-file',
          envPath,
          '--label',
          `deploycraft.environment=${environmentId}`,
          // Usage metering (T54) groups containers by this label.
          '--label',
          `project_id=${projectId}`,
          release.image,
        ],
        { signal, onLine: (line) => reporter.log(line) },
      ).finally(() => rm(dir, { recursive: true, force: true }));
    });

    await reporter.step('HEALTH_CHECK', () =>
      waitUntilHealthy(container, run, signal).catch(async (error: Error) => {
        // Why it did not start is in what the app itself printed.
        await run('docker', ['logs', '--tail', '40', container], {
          onLine: (line) => reporter.log(line),
        }).catch(() => {});
        throw error;
      }),
    );

    await reporter.step('TRAFFIC_SWITCH', () =>
      inTurn(environmentId, async () => {
        signal.throwIfAborted();
        const environment = await prisma.environment.findUnique({
          where: { id: environmentId },
          select: { currentDeploymentId: true },
        });
        if ((environment?.currentDeploymentId ?? 0) > deploymentId) {
          throw new Superseded('A newer deployment is already live');
        }
        const current = await prisma.deployment.findUnique({
          where: { id: deploymentId },
          select: { status: true },
        });
        if (current?.status !== 'BUILDING') throw new Error('The deployment was cancelled');

        // A project that gave up this address still holds it until its own route is moved.
        await syncSiteAddresses(run).catch((error: Error) =>
          logger.warn(`Changed addresses not moved yet: ${error.message}`),
        );
        await setRoute(
          { environmentId, host, userId, projectId, upstream: `${container}:${SITE_PORT}` },
          run,
        );
        await prisma.environment.update({
          where: { id: environmentId },
          data: { currentDeploymentId: deploymentId, status: 'HEALTHY' },
        });
        // T40: custom domains follow the new deployment before the old container goes.
        await syncDomainRoutes(run).catch((error: Error) =>
          logger.warn(`Custom domains not moved yet: ${error.message}`),
        );
      }),
    );
  } catch (error) {
    await remove();
    throw error;
  }

  // The new site is live, so a failed clean-up does not fail the deployment.
  await reporter
    .step('CLEANUP', () => inTurn(environmentId, () => removeOlder(release, run)))
    .catch((error: Error) => reporter.log(`Old containers were not removed: ${error.message}`));

  return siteUrl(host);
}

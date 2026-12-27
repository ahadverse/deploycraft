import { once } from 'node:events';
import {
  BUILD_CANCEL_CHANNEL,
  BUILD_QUEUE,
  GITHUB_EVENTS_QUEUE,
  SITE_ADDRESS_CHANNEL,
  type BuildJob,
  type GithubEventJob,
} from '@deploycraft/shared';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from './config';
import { AppError } from './errors/app-error';
import { logger } from './logger';
import { liveUsageKey, type LiveUsage } from './usage';

const ADD_TIMEOUT_MS = 5_000;
const KEEP_SECONDS = 7 * 24 * 60 * 60;
const KEEP = { removeOnComplete: { age: KEEP_SECONDS }, removeOnFail: { age: KEEP_SECONDS } };

interface Producer {
  connection: Redis;
  githubEvents: Queue<GithubEventJob>;
  builds: Queue<BuildJob>;
}
let producer: Producer | undefined;

// Connects on first use, so code that never queues anything needs no Redis.
function queues(): Producer {
  if (!producer) {
    // A request is waiting for us: fail fast when Redis is away.
    const connection = new Redis(config.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    connection.on('error', (error) => logger.error(`Redis: ${error.message}`));
    const open = <T>(name: string) => {
      const queue = new Queue<T>(name, { connection });
      queue.on('error', (error) => logger.error(`Queue: ${error.message}`));
      return queue;
    };
    producer = {
      connection,
      githubEvents: open<GithubEventJob>(GITHUB_EVENTS_QUEUE),
      builds: open<BuildJob>(BUILD_QUEUE),
    };
  }
  return producer;
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new AppError(503, 'QUEUE_UNAVAILABLE', 'Job queue is not reachable')),
      ADD_TIMEOUT_MS,
    );
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function enqueueGithubEvent(job: GithubEventJob): Promise<void> {
  await withTimeout(
    queues().githubEvents.add(job.type, job, {
      // GitHub redelivers with the same delivery id, and one id is queued only once.
      jobId: job.deliveryId,
      attempts: 5,
      backoff: { type: 'exponential', delay: 2_000 },
      // Kept for a week: this is also how long a redelivery is recognised.
      ...KEEP,
    }),
  );
}

/** BullMQ refuses an id that is a bare number, hence the prefix. */
const buildJobId = (deploymentId: number) => `d${deploymentId}`;

export async function enqueueBuild(deploymentId: number): Promise<void> {
  // One attempt: a failed build is recorded on the deployment, not repeated.
  await withTimeout(
    queues().builds.add(
      'build',
      { deploymentId },
      { jobId: buildJobId(deploymentId), attempts: 1, ...KEEP },
    ),
  );
}

/** Drops a waiting build, and tells the worker to stop it if it is already running. */
export async function stopBuild(deploymentId: number): Promise<void> {
  const { builds, connection } = queues();
  await withTimeout(
    (async () => {
      // remove() answers 0 for a job that a worker holds.
      await builds.remove(buildJobId(deploymentId));
      await connection.publish(BUILD_CANCEL_CHANNEL, String(deploymentId));
    })(),
  );
}

/** The connection takes no commands before it is ready, and it is opened on first use. */
async function readyConnection(): Promise<Redis> {
  const { connection } = queues();
  if (connection.status !== 'ready')
    await once(connection, 'ready', { signal: AbortSignal.timeout(2_000) });
  return connection;
}

/** Tells the worker to move a project's sites now. Unheard, it still does so within a minute. */
export async function siteAddressChanged(projectId: number): Promise<void> {
  try {
    await (await readyConnection()).publish(SITE_ADDRESS_CHANNEL, String(projectId));
  } catch (error) {
    logger.warn(`Worker not told about a new address: ${(error as Error).message}`);
  }
}

/** What the worker measured last on a project's containers. Null: not running, or no Redis. */
export async function liveUsage(projectId: number): Promise<LiveUsage | null> {
  try {
    const connection = await readyConnection();
    const value = await connection.get(liveUsageKey(projectId));
    return value ? (JSON.parse(value) as LiveUsage) : null;
  } catch (error) {
    logger.warn(`Live usage not read: ${(error as Error).message}`);
    return null;
  }
}

export interface QueueCounts {
  name: string;
  waiting: number;
  active: number;
  failed: number;
  delayed: number;
}

/** T57: Redis reachability and the job counts of each queue, for the admin System page. */
export async function queueHealth(): Promise<{
  redis: { up: boolean; latencyMs: number | null; error?: string };
  queues: QueueCounts[];
}> {
  const { connection, githubEvents, builds } = queues();
  try {
    return await withTimeout(
      (async () => {
        // A new connection refuses commands until it is ready (no offline queue).
        if (connection.status !== 'ready') {
          await new Promise<void>((resolve, reject) => {
            connection.once('ready', resolve);
            connection.once('error', reject);
          });
        }
        const started = performance.now();
        await connection.ping();
        const latencyMs = Math.round(performance.now() - started);
        const counts = await Promise.all(
          [builds, githubEvents].map(async (queue) => {
            const c = await queue.getJobCounts('waiting', 'active', 'failed', 'delayed');
            return {
              name: queue.name,
              waiting: c.waiting ?? 0,
              active: c.active ?? 0,
              failed: c.failed ?? 0,
              delayed: c.delayed ?? 0,
            };
          }),
        );
        return { redis: { up: true, latencyMs }, queues: counts };
      })(),
    );
  } catch (error) {
    return { redis: { up: false, latencyMs: null, error: (error as Error).message }, queues: [] };
  }
}

export async function closeQueues(): Promise<void> {
  if (!producer) return;
  const { connection, githubEvents, builds } = producer;
  producer = undefined;
  // close() waits for a connection, which never comes if Redis is down.
  if (connection.status === 'ready') await Promise.all([githubEvents.close(), builds.close()]);
  connection.disconnect();
}

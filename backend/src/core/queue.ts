import {
  DEPLOYMENT_BUILD_QUEUE,
  GITHUB_EVENTS_QUEUE,
  type DeploymentBuildJob,
  type GithubEventJob,
} from '@deploycraft/shared';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from './config';
import { AppError } from './errors/app-error';
import { logger } from './logger';

const ADD_TIMEOUT_MS = 5_000;
const KEEP_SECONDS = 7 * 24 * 60 * 60;

let producer: { queue: Queue<GithubEventJob>; connection: Redis } | undefined;
let buildProducer: { queue: Queue<DeploymentBuildJob>; connection: Redis } | undefined;

// Connects on first use, so code that never queues anything needs no Redis.
function githubEvents() {
  if (!producer) {
    // A request is waiting for us: fail fast when Redis is away.
    const connection = new Redis(config.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    connection.on('error', (error) => logger.error(`Redis: ${error.message}`));
    const queue = new Queue<GithubEventJob>(GITHUB_EVENTS_QUEUE, { connection });
    queue.on('error', (error) => logger.error(`Queue: ${error.message}`));
    producer = { queue, connection };
  }
  return producer.queue;
}

export async function enqueueGithubEvent(job: GithubEventJob): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new AppError(503, 'QUEUE_UNAVAILABLE', 'Job queue is not reachable')),
      ADD_TIMEOUT_MS,
    );
  });
  const add = githubEvents().add(job.type, job, {
    // GitHub redelivers with the same delivery id, and one id is queued only once.
    jobId: job.deliveryId,
    attempts: 5,
    backoff: { type: 'exponential', delay: 2_000 },
    // Kept for a week: this is also how long a redelivery is recognised.
    removeOnComplete: { age: KEEP_SECONDS },
    removeOnFail: { age: KEEP_SECONDS },
  });
  try {
    await Promise.race([add, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** One durable build job per deployment. ENV_CHANGE is read from the deployment row. */
export async function enqueueDeploymentBuild(deploymentId: number): Promise<void> {
  if (!buildProducer) {
    const connection = new Redis(config.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    connection.on('error', (error) => logger.error(`Redis: ${error.message}`));
    const queue = new Queue<DeploymentBuildJob>(DEPLOYMENT_BUILD_QUEUE, { connection });
    queue.on('error', (error) => logger.error(`Build queue: ${error.message}`));
    buildProducer = { queue, connection };
  }

  await buildProducer.queue.add(
    'build',
    { deploymentId },
    {
      jobId: `deployment-${deploymentId}`,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: { age: KEEP_SECONDS },
      removeOnFail: { age: KEEP_SECONDS },
    },
  );
}

export async function closeQueues(): Promise<void> {
  const producers = [producer, buildProducer].filter((value) => value !== undefined);
  producer = undefined;
  buildProducer = undefined;
  await Promise.all(
    producers.map(async ({ queue, connection }) => {
      // close() waits for a connection, which never comes if Redis is down.
      if (connection.status === 'ready') await queue.close();
      connection.disconnect();
    }),
  );
}

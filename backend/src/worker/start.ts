import {
  BUILD_CANCEL_CHANNEL,
  BUILD_QUEUE,
  buildJobSchema,
  deploymentChannel,
  SITE_ADDRESS_CHANNEL,
  type BuildJob,
} from '@deploycraft/shared';
import { Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import { buildDeployment, type BuildDeps } from './jobs/build';
import { syncSiteAddresses } from './jobs/caddy-sync/routes';

export const BUILD_CONCURRENCY = 2;

/** Takes builds off the queue until the returned function is called. */
export function startBuildWorker(deps: Omit<BuildDeps, 'publish'>) {
  const connect = () => {
    // A worker waits for Redis to come back instead of giving up.
    const connection = new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });
    connection.on('error', (error) => logger.error(`Redis: ${error.message}`));
    return connection;
  };
  const connection = connect();
  const publisher = connect();
  // A subscribed connection can do nothing else, so it gets its own.
  const subscriber = connect();

  const running = new Map<number, AbortController>();
  subscriber.on('message', (channel, id) => {
    if (channel === BUILD_CANCEL_CHANNEL) running.get(Number(id))?.abort();
    else
      syncSiteAddresses(deps.run).catch((error: Error) =>
        logger.error(`Site addresses not synced: ${error.message}`),
      );
  });
  subscriber.subscribe(BUILD_CANCEL_CHANNEL, SITE_ADDRESS_CHANNEL).catch((error: Error) => {
    logger.error(`Cannot listen for messages from the API: ${error.message}`);
  });

  const worker = new Worker<BuildJob>(
    BUILD_QUEUE,
    async (job) => {
      const { deploymentId } = buildJobSchema.parse(job.data);
      const controller = new AbortController();
      running.set(deploymentId, controller);
      try {
        await buildDeployment(
          deploymentId,
          {
            ...deps,
            publish: (event) =>
              publisher.publish(deploymentChannel(deploymentId), JSON.stringify(event)),
          },
          controller.signal,
        );
      } finally {
        running.delete(deploymentId);
      }
    },
    { connection, concurrency: BUILD_CONCURRENCY },
  );
  worker.on('error', (error) => logger.error(`Worker: ${error.message}`));
  // The job itself broke (not the user's build): the deployment must not stay "building".
  worker.on('failed', (job, error) => {
    logger.error(`Build job ${job?.id} failed: ${error.message}`);
    if (!job) return;
    prisma.deployment
      .updateMany({
        where: { id: job.data.deploymentId, status: { in: ['PENDING', 'BUILDING'] } },
        data: {
          status: 'FAILED',
          errorMessage: 'The build worker stopped unexpectedly',
          finishedAt: new Date(),
        },
      })
      .catch((reason: Error) => logger.error(`Deployment not updated: ${reason.message}`));
  });

  return async function stop() {
    // Not waiting for running builds: BullMQ hands them to the next worker.
    await worker.close(true);
    for (const redis of [connection, publisher, subscriber]) redis.disconnect();
  };
}

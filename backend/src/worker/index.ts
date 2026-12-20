import { prisma } from '@/core/db';
import { registerProcessErrorHandlers } from '@/core/errors/process-error-handlers';
import { logger } from '@/core/logger';
import { startBuildWorker } from './jobs/build';
import { startGithubEventsWorker } from './jobs/github-events';
import { startRuntimeLogWorker, stopRuntimeLogWorker } from './jobs/runtime-logs';
import { closeBuildLogPublisher } from './core/build-log-pipeline';
import { reconcileCaddyRoutes } from './jobs/caddy-sync';

registerProcessErrorHandlers();

let githubWorker: ReturnType<typeof startGithubEventsWorker> | undefined;
let buildWorker: ReturnType<typeof startBuildWorker> | undefined;

async function startWorkers() {
  await reconcileCaddyRoutes();
  githubWorker = startGithubEventsWorker();
  buildWorker = startBuildWorker();
  startRuntimeLogWorker();
  logger.info('Workers started — consuming github-events and deployment-builds queues');
}

async function shutdown() {
  logger.info('Shutting down worker…');
  await stopRuntimeLogWorker();
  await Promise.all([githubWorker?.close(), buildWorker?.close()]);
  await closeBuildLogPublisher();
  await prisma.$disconnect();
  process.exit(0);
}

process.once('SIGINT', () => {
  void shutdown();
});
process.once('SIGTERM', () => {
  void shutdown();
});

void startWorkers().catch((error: unknown) => {
  logger.fatal({ error }, 'Worker startup failed');
  process.exitCode = 1;
});

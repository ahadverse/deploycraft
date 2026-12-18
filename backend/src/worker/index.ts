import { prisma } from '@/core/db';
import { registerProcessErrorHandlers } from '@/core/errors/process-error-handlers';
import { logger } from '@/core/logger';
import { startGithubEventsWorker } from './jobs/github-events';

registerProcessErrorHandlers();

const worker = startGithubEventsWorker();
logger.info('Worker started — consuming github-events queue');

async function shutdown() {
  logger.info('Shutting down worker…');
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.once('SIGINT', () => {
  void shutdown();
});
process.once('SIGTERM', () => {
  void shutdown();
});
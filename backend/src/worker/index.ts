import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { registerProcessErrorHandlers } from '@/core/errors/process-error-handlers';
import { getRepoToken } from '@/core/github/app';
import { logger } from '@/core/logger';
import { run } from './core';
import { BUILD_CONCURRENCY, startBuildWorker } from './start';

// The build worker: its own process, so a build never slows the API down.
registerProcessErrorHandlers();

const stop = startBuildWorker({ run, getToken: getRepoToken });
logger.info(
  { color: ['bold', 'cyan'] },
  `Build worker ready (${BUILD_CONCURRENCY} builds at a time, registry ${config.REGISTRY_URL})`,
);

function shutdown() {
  setTimeout(() => process.exit(1), 10_000).unref();
  void stop()
    .then(() => prisma.$disconnect())
    .then(() => process.exit(0));
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

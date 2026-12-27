import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { registerProcessErrorHandlers } from '@/core/errors/process-error-handlers';
import { getRepoToken } from '@/core/github/app';
import { logger } from '@/core/logger';
import { run } from './core';
import { startDomainSync } from './jobs/caddy-sync/domains';
import { startCronRunner } from './jobs/cron';
import { startGithubEventsWorker } from './jobs/github-events';
import { startPreviews } from './jobs/preview';
import { startUsage } from './jobs/usage';
import { BUILD_CONCURRENCY, startBuildWorker } from './start';

// The build worker: its own process, so a build never slows the API down.
registerProcessErrorHandlers();

const stop = startBuildWorker({ run, getToken: getRepoToken });
// T41: pushes and pull requests from the GitHub webhook become deployments (PR → preview).
const githubEvents = startGithubEventsWorker();
// T42: enabled cron jobs run here, at the start of each minute.
const stopCron = startCronRunner();
// T40: Caddy routes and HTTPS status of verified custom domains.
const stopDomains = startDomainSync(run);
const stopPreviews = startPreviews(run);
// T54: what the live sites use.
const stopUsage = startUsage();
logger.info(
  { color: ['bold', 'cyan'] },
  `Build worker ready (${BUILD_CONCURRENCY} builds at a time, registry ${config.REGISTRY_URL})`,
);

function shutdown() {
  setTimeout(() => process.exit(1), 10_000).unref();
  stopDomains();
  stopPreviews();
  stopUsage();
  void Promise.allSettled([stop(), githubEvents.close(), stopCron()])
    .then(() => prisma.$disconnect())
    .then(() => process.exit(0));
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

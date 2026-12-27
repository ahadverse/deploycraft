import { Redis } from 'ioredis';
import { config } from '@/core/config';
import { logger } from '@/core/logger';
import { liveUsageKey } from '@/core/usage';
import { sampleContainers, syncContainers } from './containers';
import { syncVisits } from './visits';

// Usage metering (T54): what the live sites use, for the charts and for the plan's limits.

const EVERY_MS = 15_000;
/** The last measurement goes away when the site does. */
const LIVE_SECONDS = 60;

export function startUsage(): () => void {
  const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
  redis.on('error', (error) => logger.error(`Redis: ${error.message}`));
  const jobs = {
    Visits: () => syncVisits(),
    'CPU and memory': () =>
      syncContainers(sampleContainers, (projectId, usage) =>
        redis.set(liveUsageKey(projectId), JSON.stringify(usage), 'EX', LIVE_SECONDS),
      ),
  };
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    for (const [name, job] of Object.entries(jobs)) {
      await job().catch((error: Error) => logger.error(`${name} not measured: ${error.message}`));
    }
    busy = false;
  };
  void tick();
  const timer = setInterval(() => void tick(), EVERY_MS);
  return () => {
    clearInterval(timer);
    redis.disconnect();
  };
}

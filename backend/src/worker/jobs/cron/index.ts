import { Redis } from 'ioredis';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import { assertPublicUrl } from '@/core/public-url';
import { notifyUser } from '@/modules/notifications/notifications.sender';
import { cronMatches } from './schedule';

export { isPrivateAddress } from '@/core/public-url';

// T42: runs enabled cron jobs. A job's target is a path of the environment's live site
// ("/api/cron") or a public http(s) URL; it is called with GET.

const TIMEOUT_MS = 30_000;
const MAX_OUTPUT = 2_000;

interface DueJob {
  id: number;
  target: string;
  liveUrl: string | null;
}

/** The URL a job calls. A path goes to the environment's live site. */
export async function targetUrl(job: DueJob): Promise<URL> {
  if (job.target.startsWith('/')) {
    if (!job.liveUrl) throw new Error('The environment has no live deployment');
    // Kept under the site's own path, if it has one.
    return new URL(job.liveUrl.replace(/\/+$/, '') + job.target);
  }
  const url = new URL(job.target);
  await assertPublicUrl(url);
  return url;
}

export async function runCronJob(job: DueJob, startedAt = new Date()): Promise<void> {
  const run = await prisma.cronRun.create({
    data: { cronJobId: job.id, status: 'RUNNING', startedAt },
    select: { id: true },
  });
  let status: 'SUCCESS' | 'FAILED' = 'FAILED';
  let output: string;
  try {
    const url = await targetUrl(job);
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'user-agent': 'DeployCraft-Cron/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await response.text().catch(() => '')).slice(0, MAX_OUTPUT);
    status = response.ok ? 'SUCCESS' : 'FAILED';
    output = `HTTP ${response.status}${body ? `\n${body}` : ''}`;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    output = (error as Error).name === 'TimeoutError' ? 'Timed out after 30 seconds' : reason;
  }
  await prisma.cronRun.update({
    where: { id: run.id },
    data: { status, output, finishedAt: new Date() },
  });
  await prisma.cronJob.update({
    where: { id: job.id },
    data: { lastRunAt: startedAt, lastStatus: status },
  });
  if (status === 'FAILED') void notifyCronFailed(job.id, output);
}

/** M8.5: tells the project owner that a cron job failed. Never throws. */
async function notifyCronFailed(cronId: number, output: string) {
  try {
    const cron = await prisma.cronJob.findUnique({
      where: { id: cronId },
      select: {
        target: true,
        environment: { select: { name: true, project: { select: { userId: true, name: true } } } },
      },
    });
    if (!cron) return;
    const { project } = cron.environment;
    await notifyUser(project.userId, 'CRON_FAILED', {
      title: `Cron job failed: ${project.name} (${cron.environment.name})`,
      text: `${cron.target}\n${output.slice(0, 500)}`,
      url: `${config.FRONTEND_URL}/crons`,
    });
  } catch (error) {
    logger.warn(`Cron ${cronId} failure not notified: ${(error as Error).message}`);
  }
}

/** Runs every enabled job whose schedule fires at `now` (to the minute). */
export async function runDueCronJobs(now = new Date()): Promise<number> {
  const jobs = await prisma.cronJob.findMany({
    where: {
      enabled: true,
      environment: { project: { status: 'ACTIVE', user: { status: 'ACTIVE' } } },
    },
    select: {
      id: true,
      schedule: true,
      target: true,
      environment: { select: { currentDeployment: { select: { url: true } } } },
    },
  });
  const due = jobs.filter((job) => cronMatches(job.schedule, now));
  await Promise.allSettled(
    due.map((job) =>
      runCronJob(
        { id: job.id, target: job.target, liveUrl: job.environment.currentDeployment?.url ?? null },
        now,
      ).catch((error: Error) => logger.error(`Cron job ${job.id}: ${error.message}`)),
    ),
  );
  return due.length;
}

/** Ticks at the start of every minute. With several workers, one Redis key lets one run it. */
export function startCronRunner(): () => Promise<void> {
  const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1 });
  redis.on('error', (error) => logger.error(`Redis (cron): ${error.message}`));
  let timer: NodeJS.Timeout | undefined;

  const tick = async () => {
    const minute = new Date();
    minute.setUTCSeconds(0, 0);
    try {
      const claimed = await redis.set(`cron:tick:${minute.getTime()}`, '1', 'EX', 120, 'NX');
      if (claimed) {
        const count = await runDueCronJobs(minute);
        if (count > 0) logger.info(`Ran ${count} cron job(s)`);
      }
    } catch (error) {
      logger.error(`Cron tick failed: ${(error as Error).message}`);
    }
  };
  const schedule = () => {
    // A second past the minute, so the clock is safely on the new minute.
    timer = setTimeout(
      () => {
        void tick();
        schedule();
      },
      60_000 - (Date.now() % 60_000) + 1_000,
    );
  };
  schedule();

  return async () => {
    clearTimeout(timer);
    redis.disconnect();
  };
}

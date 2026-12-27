import { stripVTControlCharacters } from 'node:util';
import type { DeploymentEvent } from '@deploycraft/shared';
import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import type { DeploymentStatus, DeploymentStepName } from '@/generated/prisma/enums';
import { errorIn } from './cause';

export type Publish = (event: DeploymentEvent) => Promise<unknown>;

const MAX_LINE = 4_000;
const TAIL_LINES = 20;
const BATCH_LINES = 100;
const BATCH_WAIT_MS = 200;

/** Everything a running build tells the outside world: step rows in the database, live events. */
export function createReporter(deploymentId: number, publish: Publish) {
  let seq = 0;
  let mask = (line: string) => line;
  const tail: string[] = [];
  /** The first error the current step printed: later ones tend to follow from it. */
  let cause: string | null = null;

  // T30: a log line is saved before it is published, and events leave in order. A live
  // viewer reads the saved lines, then follows the channel, so it misses nothing.
  let pending: { seq: number; line: string; ts: Date }[] = [];
  let timer: NodeJS.Timeout | undefined;
  let chain: Promise<void> = Promise.resolve();
  const enqueue = (work: () => Promise<unknown>) => {
    chain = chain.then(work).then(
      () => undefined,
      (error: Error) => logger.warn(`Build event not sent: ${error.message}`),
    );
    return chain;
  };
  // Live updates are best effort: the database holds the result.
  const safePublish = async (event: DeploymentEvent) => {
    try {
      await publish(event);
    } catch (error) {
      logger.warn(`Event not published: ${(error as Error).message}`);
    }
  };

  const flushLogs = async () => {
    clearTimeout(timer);
    timer = undefined;
    if (pending.length === 0) return;
    const batch = pending;
    pending = [];
    try {
      await prisma.buildLog.createMany({
        data: batch.map((entry) => ({ deploymentId, ...entry })),
      });
    } catch (error) {
      logger.warn(`Build log not saved: ${(error as Error).message}`);
    }
    await Promise.all(
      batch.map((entry) =>
        safePublish({
          type: 'log',
          deploymentId,
          seq: entry.seq,
          line: entry.line,
          at: entry.ts.toISOString(),
        }),
      ),
    );
  };
  const send = (event: DeploymentEvent) =>
    enqueue(async () => {
      await flushLogs();
      await safePublish(event);
    });
  const at = () => new Date().toISOString();

  return {
    /** Every line logged after this goes through `next` as well. */
    addMask(next: (line: string) => string) {
      const before = mask;
      mask = (line) => next(before(line));
    },

    log(line: string) {
      // Mask first: cutting a line could leave half a secret that no longer matches.
      const safe = mask(stripVTControlCharacters(line)).slice(0, MAX_LINE);
      cause ??= errorIn(safe);
      tail.push(safe);
      if (tail.length > TAIL_LINES) tail.shift();
      seq += 1;
      pending.push({ seq, line: safe, ts: new Date() });
      if (pending.length >= BATCH_LINES) void enqueue(flushLogs);
      else timer ??= setTimeout(() => void enqueue(flushLogs), BATCH_WAIT_MS);
    },

    tail: () => tail.join('\n'),
    cause: () => cause,

    /** Resolves once every line so far is saved and every event sent. */
    drain: () => enqueue(flushLogs),

    status(
      status: DeploymentStatus,
      url: string | null = null,
      errorMessage: string | null = null,
    ) {
      void send({ type: 'status', deploymentId, status, url, errorMessage, at: at() });
    },

    async step<T>(name: DeploymentStepName, work: () => Promise<T>): Promise<T> {
      cause = null;
      const { id } = await prisma.deploymentStep.create({
        data: { deploymentId, name, status: 'RUNNING', startedAt: new Date() },
        select: { id: true },
      });
      void send({ type: 'step', deploymentId, name, status: 'RUNNING', at: at() });

      const finish = async (status: 'SUCCESS' | 'FAILED') => {
        await prisma.deploymentStep.update({
          where: { id },
          data: { status, finishedAt: new Date() },
        });
        void send({ type: 'step', deploymentId, name, status, at: at() });
      };
      try {
        const result = await work();
        await finish('SUCCESS');
        return result;
      } catch (error) {
        await finish('FAILED');
        throw error;
      }
    },

    async skip(name: DeploymentStepName) {
      await prisma.deploymentStep.create({ data: { deploymentId, name, status: 'SKIPPED' } });
      void send({ type: 'step', deploymentId, name, status: 'SKIPPED', at: at() });
    },
  };
}

export type Reporter = ReturnType<typeof createReporter>;

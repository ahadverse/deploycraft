import { Redis } from 'ioredis';
import { prisma } from '@/core/db';
import { config } from '@/core/config';
import { deploymentLogChannel } from '@/core/deployment-log-channel';

const BATCH_SIZE = 50;
const FLUSH_INTERVAL_MS = 250;
let publisher: Redis | undefined;

function getPublisher(): Redis {
  if (!publisher) {
    publisher = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 3 });
    publisher.on('error', () => undefined);
  }
  return publisher;
}

export interface BuildLogPipeline {
  append(line: string): void;
  flush(): Promise<void>;
  readonly nextSequence: number;
}

export function createBuildLogPipeline(
  deploymentId: number,
  firstSequence: number,
  mask: (line: string) => string,
): BuildLogPipeline {
  let sequence = firstSequence;
  const pending: Array<{ deploymentId: number; seq: number; line: string }> = [];
  let chain = Promise.resolve();
  let failure: unknown;

  const flushBatch = async () => {
    if (pending.length === 0) return;
    const batch = pending.slice();
    await prisma.buildLog.createMany({ data: batch });
    pending.splice(0, batch.length);
  };
  const timer = setInterval(() => {
    chain = chain.then(flushBatch).catch((error: unknown) => {
      failure ??= error;
    });
  }, FLUSH_INTERVAL_MS);
  timer.unref();

  return {
    get nextSequence() {
      return sequence;
    },
    append(rawLine) {
      const line = mask(rawLine);
      const event = { deploymentId, seq: sequence++, line, ts: new Date().toISOString() };
      chain = chain
        .then(async () => {
          try {
            await getPublisher().publish(deploymentLogChannel(deploymentId), JSON.stringify(event));
          } catch (error) {
            failure ??= error;
          }
          pending.push({ deploymentId, seq: event.seq, line });
          if (pending.length >= BATCH_SIZE) await flushBatch();
        })
        .catch((error: unknown) => {
          failure ??= error;
        });
    },
    async flush() {
      clearInterval(timer);
      await chain;
      await flushBatch();
      if (failure)
        throw failure instanceof Error ? failure : new Error('Saving the build log failed');
    },
  };
}

export async function closeBuildLogPublisher(): Promise<void> {
  if (!publisher) return;
  const current = publisher;
  publisher = undefined;
  if (current.status === 'ready') await current.quit();
  else current.disconnect();
}

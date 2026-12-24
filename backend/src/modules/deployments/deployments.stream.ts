import {
  deploymentChannel,
  deploymentEventSchema,
  type DeploymentEvent,
} from '@deploycraft/shared';
import type { Request, Response } from 'express';
import { Redis } from 'ioredis';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { openSse } from '@/core/http/sse';
import { logger } from '@/core/logger';

// T30: one subscribed Redis connection for the whole API, shared by every open log viewer.
type Listener = (event: DeploymentEvent) => void;
let subscriber: Redis | undefined;
const channels = new Map<string, { listeners: Set<Listener>; ready: Promise<unknown> }>();

function getSubscriber(): Redis {
  if (!subscriber) {
    subscriber = new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });
    subscriber.on('error', (error) => logger.error(`Redis (log stream): ${error.message}`));
    subscriber.on('message', (channel, message) => {
      const entry = channels.get(channel);
      if (!entry) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(message);
      } catch {
        return;
      }
      const event = deploymentEventSchema.safeParse(parsed);
      if (!event.success) return;
      for (const listener of entry.listeners) listener(event.data);
    });
  }
  return subscriber;
}

/** Resolves once the channel is subscribed. Call the returned function to stop. */
async function listen(deploymentId: number, listener: Listener): Promise<() => void> {
  const channel = deploymentChannel(deploymentId);
  let entry = channels.get(channel);
  if (!entry) {
    entry = { listeners: new Set(), ready: getSubscriber().subscribe(channel) };
    channels.set(channel, entry);
  }
  entry.listeners.add(listener);
  const current = entry;
  try {
    await current.ready;
  } catch (error) {
    current.listeners.delete(listener);
    if (current.listeners.size === 0) channels.delete(channel);
    throw error;
  }
  return () => {
    current.listeners.delete(listener);
    if (current.listeners.size === 0 && channels.get(channel) === current) {
      channels.delete(channel);
      getSubscriber()
        .unsubscribe(channel)
        .catch(() => {});
    }
  };
}

const FINISHED = new Set(['SUCCESS', 'FAILED', 'CANCELLED', 'ROLLED_BACK']);
const PAGE = 1_000;

/**
 * Saved lines after `after`, then live events, as Server-Sent Events. The id of a log event is
 * its seq, so a reconnecting browser (Last-Event-ID) resumes without gaps or repeats. Check the
 * permissions before calling this.
 */
export async function streamDeploymentLog(
  deploymentId: number,
  after: number,
  req: Request,
  res: Response,
): Promise<void> {
  let lastSeq = after;
  let live = false;
  const early: DeploymentEvent[] = [];

  // Subscribe first: whatever is saved after the reads below arrives on the channel.
  const stop = await listen(deploymentId, (event) => {
    if (live) handle(event);
    else early.push(event);
  });
  const stream = openSse(req, res);
  let open = true;
  stream.onClose(() => {
    open = false;
    stop();
  });

  const finish = () => {
    if (!open) return;
    stream.send('done', { deploymentId });
    stream.close();
  };
  function handle(event: DeploymentEvent) {
    if (!open) return;
    if (event.type === 'log') {
      if (event.seq <= lastSeq) return;
      lastSeq = event.seq;
      stream.send('log', event, event.seq);
      return;
    }
    stream.send(event.type, event);
    if (event.type === 'status' && FINISHED.has(event.status)) finish();
  }

  try {
    // Status before lines: the worker saves the whole log before it marks the row finished.
    const deployment = await prisma.deployment.findUnique({
      where: { id: deploymentId },
      select: { status: true, url: true, errorMessage: true },
    });
    for (;;) {
      const lines = await prisma.buildLog.findMany({
        where: { deploymentId, seq: { gt: lastSeq } },
        orderBy: { seq: 'asc' },
        take: PAGE,
        select: { seq: true, line: true, ts: true },
      });
      for (const { seq, line, ts } of lines) {
        handle({ type: 'log', deploymentId, seq, line, at: ts.toISOString() });
      }
      if (lines.length < PAGE || !open) break;
    }
    if (deployment && FINISHED.has(deployment.status)) {
      handle({
        type: 'status',
        deploymentId,
        status: deployment.status,
        url: deployment.url,
        errorMessage: deployment.errorMessage,
        at: new Date().toISOString(),
      });
      return;
    }
    live = true;
    for (const event of early.splice(0)) handle(event);
  } catch (error) {
    logger.error(`Log stream ${deploymentId}: ${(error as Error).message}`);
    if (open) stream.close();
  }
}

export async function closeLogStreams(): Promise<void> {
  const current = subscriber;
  subscriber = undefined;
  channels.clear();
  current?.disconnect();
}

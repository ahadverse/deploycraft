import type { Request, Response } from 'express';
import { Redis } from 'ioredis';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { deploymentLogChannel } from '@/core/deployment-log-channel';
import { badRequest, notFound, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { openSse } from '@/core/http/sse';
import { assertOwnership } from '@/modules/auth';

const parseDeploymentId = (raw: string | string[] | undefined): number => {
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isSafeInteger(id) || id < 1) throw badRequest('Invalid deployment id');
  return id;
};

const parseSequence = (raw: string | undefined): number => {
  if (!raw) return 0;
  const sequence = Number(raw);
  if (!Number.isSafeInteger(sequence) || sequence < 0) throw badRequest('Invalid log cursor');
  return sequence;
};

const streamLogs = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  const deploymentId = parseDeploymentId(req.params.id);
  const deployment = await prisma.deployment.findUnique({
    where: { id: deploymentId },
    select: { id: true, status: true, project: { select: { userId: true } } },
  });
  if (!deployment) throw notFound('Deployment not found');
  assertOwnership(req.user, deployment.project.userId);

  const after = parseSequence(req.get('last-event-id') ?? String(req.query.after ?? ''));
  const stream = openSse(req, res);
  const subscriber = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 3 });
  const channel = deploymentLogChannel(deploymentId);
  let cursor = after;
  let replaying = true;
  let closed = false;
  const pending = new Map<number, { seq: number; line: string; ts: string }>();
  let statusPoll: NodeJS.Timeout | undefined;

  const deliver = (event: { seq: number; line: string; ts: string }) => {
    if (closed || event.seq <= cursor) return;
    cursor = event.seq;
    stream.send('log', event, event.seq);
  };
  const onMessage = (messageChannel: string, raw: string) => {
    if (messageChannel !== channel) return;
    try {
      const event = JSON.parse(raw) as { seq: number; line: string; ts: string };
      if (!Number.isSafeInteger(event.seq) || typeof event.line !== 'string') return;
      if (replaying) pending.set(event.seq, event);
      else deliver(event);
    } catch {
      // Ignore malformed messages; the database replay remains authoritative.
    }
  };

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (statusPoll) clearInterval(statusPoll);
    subscriber.removeListener('message', onMessage);
    subscriber.disconnect();
  };
  stream.onClose(cleanup);

  try {
    subscriber.on('message', onMessage);
    await subscriber.subscribe(channel);
    while (!closed) {
      const rows = await prisma.buildLog.findMany({
        where: { deploymentId, seq: { gt: cursor } },
        orderBy: { seq: 'asc' },
        take: 500,
        select: { seq: true, line: true, ts: true },
      });
      for (const row of rows) deliver({ seq: row.seq, line: row.line, ts: row.ts.toISOString() });
      if (rows.length < 500) break;
    }
    replaying = false;
    for (const event of [...pending.values()].sort((left, right) => left.seq - right.seq)) deliver(event);
    pending.clear();

    if (['SUCCESS', 'FAILED', 'CANCELLED', 'ROLLED_BACK'].includes(deployment.status)) {
      stream.send('complete', { status: deployment.status }, cursor || undefined);
      stream.close();
      cleanup();
    } else {
      statusPoll = setInterval(() => {
        void prisma.deployment
          .findUnique({ where: { id: deploymentId }, select: { status: true } })
          .then((current) => {
            if (!current || !['SUCCESS', 'FAILED', 'CANCELLED', 'ROLLED_BACK'].includes(current.status)) return;
            stream.send('complete', { status: current.status }, cursor || undefined);
            stream.close();
            cleanup();
          })
          .catch(() => undefined);
      }, 2_000);
      statusPoll.unref();
    }
  } catch {
    stream.send('stream_error', { message: 'Could not read deployment logs' });
    stream.close();
    cleanup();
  }
});

export const DeploymentController = { streamLogs };

import { afterAll, describe, expect, it, vi } from 'vitest';
import { closeQueues, enqueueGithubEvent } from '@/core/queue';

vi.hoisted(() => {
  // A real Redis when one is given (CI), else a port where nothing listens.
  process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:1';
});

const job = {
  type: 'push' as const,
  deliveryId: `test-${crypto.randomUUID()}`,
  installationId: 1,
  repoId: 1,
  repoFullName: 'octo/site',
  branch: 'main',
  commitSha: 'a'.repeat(40),
  commitMessage: null,
  commitAuthor: null,
  commitAt: null,
};

afterAll(closeQueues);

describe.skipIf(!process.env.TEST_REDIS_URL)('queue with Redis', () => {
  it('queues one job however often a delivery arrives', async () => {
    const { Queue } = await import('bullmq');
    const { Redis } = await import('ioredis');
    const connection = new Redis(process.env.TEST_REDIS_URL!, { maxRetriesPerRequest: null });
    const queue = new Queue('github-events', { connection });

    await enqueueGithubEvent(job);
    await enqueueGithubEvent(job);

    const waiting = await queue.getJobs(['waiting', 'prioritized', 'delayed']);
    const mine = waiting.filter((item) => item.id === job.deliveryId);
    expect(mine.map((item) => item.data as unknown)).toEqual([job]);

    await mine[0]!.remove();
    await queue.close();
    connection.disconnect();
  });
});

describe.skipIf(!process.env.TEST_REDIS_URL)('webhook to queue', () => {
  it('puts a signed push delivery on the queue', async () => {
    const { createHmac } = await import('node:crypto');
    const { Queue } = await import('bullmq');
    const { Redis } = await import('ioredis');
    const { handleGithubDelivery } = await import('@/modules/webhooks');
    const rawBody = Buffer.from(
      JSON.stringify({
        ref: 'refs/heads/main',
        after: 'b'.repeat(40),
        deleted: false,
        installation: { id: 1 },
        repository: { id: 1, full_name: 'octo/site' },
        head_commit: null,
      }),
    );
    const deliveryId = `test-${crypto.randomUUID()}`;
    const signature = `sha256=${createHmac('sha256', 'test-webhook-secret').update(rawBody).digest('hex')}`;

    await handleGithubDelivery({ event: 'push', deliveryId, signature, rawBody });

    const connection = new Redis(process.env.TEST_REDIS_URL!, { maxRetriesPerRequest: null });
    const queue = new Queue('github-events', { connection });
    const stored = await queue.getJob(deliveryId);
    expect(stored?.data).toMatchObject({ type: 'push', branch: 'main', repoFullName: 'octo/site' });

    await stored!.remove();
    await queue.close();
    connection.disconnect();
  });
});

describe.skipIf(process.env.TEST_REDIS_URL)('queue without Redis', () => {
  it('fails with 503 instead of hanging', async () => {
    await expect(enqueueGithubEvent(job)).rejects.toMatchObject({ status: 503 });
  }, 15_000);
});

import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { handleGithubDelivery } from '@/modules/webhooks';

const sha = 'a'.repeat(40);
const repository = { id: 5, full_name: 'octo/site' };
const installation = { id: 42 };
const push = {
  ref: 'refs/heads/main',
  after: sha,
  deleted: false,
  repository,
  installation,
  head_commit: {
    message: 'fix',
    timestamp: '2026-12-16T12:00:00+06:00',
    author: { name: 'Octo' },
  },
};

const sign = (body: Buffer) =>
  `sha256=${createHmac('sha256', 'test-webhook-secret').update(body).digest('hex')}`;

async function deliver(event: string, payload: unknown, signature?: string) {
  const rawBody = Buffer.from(JSON.stringify(payload));
  const enqueue = vi.fn(() => Promise.resolve());
  const result = handleGithubDelivery(
    { event, deliveryId: 'd-1', rawBody, signature: signature ?? sign(rawBody) },
    enqueue,
  );
  return { result, enqueue };
}

describe('GitHub webhook (T08)', () => {
  it('queues nothing for a bad or missing signature', async () => {
    for (const signature of ['', 'sha256=00', sign(Buffer.from('other body'))]) {
      const { result, enqueue } = await deliver('push', push, signature);
      await expect(result).rejects.toMatchObject({ status: 401 });
      expect(enqueue).not.toHaveBeenCalled();
    }
  });

  it('turns a branch push into a job, with the commit time in UTC', async () => {
    const { result, enqueue } = await deliver('push', push);
    await expect(result).resolves.toEqual({ queued: true });
    expect(enqueue).toHaveBeenCalledWith({
      type: 'push',
      deliveryId: 'd-1',
      installationId: 42,
      repoId: 5,
      repoFullName: 'octo/site',
      branch: 'main',
      commitSha: sha,
      commitMessage: 'fix',
      commitAuthor: 'Octo',
      commitAt: '2026-12-16T06:00:00.000Z',
    });
  });

  it('marks a pull request from a fork', async () => {
    const { result, enqueue } = await deliver('pull_request', {
      action: 'opened',
      number: 3,
      repository,
      installation,
      pull_request: {
        title: 'New page',
        merged: false,
        head: { ref: 'page', sha, repo: { id: 6 } },
        base: { ref: 'main' },
      },
    });
    await result;
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'pull_request', prNumber: 3, fromFork: true }),
    );
  });

  it.each([
    ['ping', { zen: 'hi' }],
    ['push', { ...push, deleted: true }],
    ['push', { ...push, ref: 'refs/tags/v1' }],
  ])('ignores %s events with nothing to build', async (event, payload) => {
    const { result, enqueue } = await deliver(event, payload);
    await expect(result).resolves.toEqual({ queued: false });
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('rejects a signed payload it cannot read', async () => {
    const { result } = await deliver('push', { ref: 'refs/heads/main' });
    await expect(result).rejects.toMatchObject({ status: 400 });
  });
});

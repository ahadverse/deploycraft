import { writeFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Run } from '@/worker/core';

const db = vi.hoisted(() => ({
  environment: { findMany: vi.fn() },
  projectPreview: { upsert: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db }));

const { syncPreviews } = await import('@/worker/jobs/preview');

let calls: string[];
let fail: string | undefined;
const run: Run = async (_command, args) => {
  calls.push(args.join(' '));
  if (fail && args[0] === fail) throw new Error('no');
  if (args[0] === 'cp') await writeFile(args[2]!, 'picture');
};
const site = (id: number, over: Record<string, unknown> = {}) => ({
  currentDeployment: { id, url: `https://site-${id}.example.com` },
  project: { id: 3, framework: 'Next.js', preview: null, ...over },
});
const answer = (type: string, status = 200) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('', { status, headers: { 'content-type': type } }));

describe('pictures of live sites', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    calls = [];
    fail = undefined;
  });
  afterEach(() => vi.restoreAllMocks());

  it('takes one of a new live site, in a container without rights', async () => {
    answer('text/html; charset=utf-8');
    db.environment.findMany.mockResolvedValue([site(31)]);
    await syncPreviews(run);
    const started = calls.find((line) => line.startsWith('run '))!;
    expect(started).toContain('--cap-drop ALL');
    expect(started).toMatch(/ https:\/\/site-31\.example\.com$/);
    expect(calls.at(-1)).toBe('rm --force dc-shot-31');
    expect(db.projectPreview.upsert.mock.calls[0]![0]).toMatchObject({
      where: { projectId: 3 },
      update: { deploymentId: 31, image: new Uint8Array(Buffer.from('picture')) },
    });
  });

  it('leaves a backend and a site with a current picture alone', async () => {
    const fetched = answer('text/html');
    db.environment.findMany.mockResolvedValue([
      site(32, { framework: 'NestJS' }),
      site(33, { framework: 'Express' }),
      site(34, { preview: { deploymentId: 34 } }),
    ]);
    await syncPreviews(run);
    expect(fetched).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('does not picture what is not a page', async () => {
    const fetched = answer('application/json');
    db.environment.findMany.mockResolvedValue([site(35)]);
    await syncPreviews(run);
    await syncPreviews(run);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
  });

  it('gives up on a site after three tries', async () => {
    answer('text/html');
    fail = 'run';
    db.environment.findMany.mockResolvedValue([site(36)]);
    for (let round = 0; round < 5; round += 1) await syncPreviews(run);
    expect(calls.filter((line) => line.startsWith('run '))).toHaveLength(3);
    expect(db.projectPreview.upsert).not.toHaveBeenCalled();
  });
});

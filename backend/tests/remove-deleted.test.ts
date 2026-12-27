import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Run } from '@/worker/core';

const sites = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'remove-deleted-')), 'sites');
  process.env.CADDY_SITES_DIR = dir;
  return dir;
});
const db = vi.hoisted(() => ({
  project: { findMany: vi.fn() },
  environment: { findMany: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db }));

const { removeDeleted } = await import('@/worker/jobs/remove');

let calls: string[];
let fail: string | undefined;
/** Project 3 (environments 5 and 6) and project 4 (environment 8) are on the server. */
const run: Run = async (_command, args, options = {}) => {
  const line = args.join(' ');
  const say = (...lines: string[]) => lines.forEach((text) => options.onLine?.(text));
  if (args[0] === 'ps') return say('dc-p3-e5-d31', 'dc-p3-e6-d32', 'dc-p4-e8-d40', 'not-ours');
  if (line.startsWith('image ls')) {
    return say(
      'localhost:5000/project-3:31',
      'localhost:5000/project-4:40',
      'postgres:18',
      'project-3:1',
    );
  }
  if (line.startsWith('buildx du')) {
    return say(
      '[project-3-install 3/4] COPY . .',
      'mount / from exec /bin/sh -c : project-9-build && sh /deploycraft/build.sh',
      '[project-4-site 2/2] COPY --from=project-4-build /app /srv',
      'local source for context',
    );
  }
  if (line.includes(' ls /var/lib/registry')) return say('project-3', 'project-4');
  calls.push(line);
  if (fail && line.includes(fail)) throw new Error('no');
};
const exists = (projects: number[], environments: number[]) => {
  db.project.findMany.mockResolvedValue(projects.map((id) => ({ id })));
  db.environment.findMany.mockResolvedValue(environments.map((id) => ({ id })));
};

describe('what a deleted project leaves on the server', () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    calls = [];
    fail = undefined;
    await mkdir(sites, { recursive: true });
    for (const id of [5, 6, 8]) await writeFile(join(sites, `env-${id}.caddy`), 'site');
    await writeFile(join(sites, 'domain-1.caddy'), 'site');
  });

  it('touches nothing while every project exists', async () => {
    exists([3, 4, 9], [5, 6, 8]);
    await removeDeleted(run);
    expect(calls).toEqual([]);
  });

  it('removes the addresses, containers and images of a deleted project only', async () => {
    exists([4], [8]);
    await removeDeleted(run);
    expect((await readdir(sites)).sort()).toEqual(['domain-1.caddy', 'env-8.caddy']);
    expect(calls).toContain('rm --force --volumes dc-p3-e5-d31 dc-p3-e6-d32');
    expect(calls).toContain('image rm --force localhost:5000/project-3:31');
    expect(calls.find((line) => line.includes(' rm -rf '))).toMatch(/repositories\/project-3$/);
    expect(calls.some((line) => line.includes('garbage-collect'))).toBe(true);
    expect(calls).toContain('buildx prune --all --force --filter description~=project-3-');
    // Project 9 never got further than a failed build.
    expect(calls).toContain('buildx prune --all --force --filter description~=project-9-');
    expect(calls.join('\n')).not.toMatch(/project-4|p4-/);
  });

  it('removes one deleted environment and keeps its project', async () => {
    exists([3, 4, 9], [5, 8]);
    await removeDeleted(run);
    expect((await readdir(sites)).sort()).toEqual(['domain-1.caddy', 'env-5.caddy', 'env-8.caddy']);
    expect(calls).toContain('rm --force --volumes dc-p3-e6-d32');
    expect(calls.some((line) => line.startsWith('image rm'))).toBe(false);
  });

  it('keeps everything when the database does not answer', async () => {
    db.project.findMany.mockRejectedValue(new Error('down'));
    db.environment.findMany.mockResolvedValue([]);
    await expect(removeDeleted(run)).rejects.toThrow('down');
    expect(calls).toEqual([]);
    expect(await readdir(sites)).toHaveLength(4);
  });

  it('tries an address again after Caddy refused', async () => {
    exists([4], [8]);
    fail = 'caddy reload';
    await expect(removeDeleted(run)).rejects.toThrow('no');
    expect(await readdir(sites)).toHaveLength(4);
  });
});

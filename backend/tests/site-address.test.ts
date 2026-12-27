import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sites = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'site-address-')), 'sites');
  process.env.CADDY_SITES_DIR = dir;
  return dir;
});
const db = vi.hoisted(() => ({
  environment: { findMany: vi.fn() },
  deployment: { updateMany: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db }));

const { syncSiteAddresses } = await import('@/worker/jobs/caddy-sync/routes');

const site = (host: string, upstream: string, meter = '\timport usage u7-p3\n') =>
  `# Written by the build worker. Do not edit.\nhttp://${host}.localhost {\n${meter}\treverse_proxy ${upstream}:8080\n}\n`;
const env = (id: number, slug: string, name = 'production') => ({
  id,
  name,
  currentDeploymentId: id * 10,
  project: { id: 3, userId: 7, slug },
});
const file = (id: number) => readFile(join(sites, `env-${id}.caddy`), 'utf8');

describe('a changed site address', () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    await mkdir(sites, { recursive: true });
    await writeFile(join(sites, 'env-1.caddy'), site('shop-1111', 'dc-a'));
    await writeFile(join(sites, 'env-2.caddy'), site('blog-2222', 'dc-b'));
  });

  it('moves the site and keeps its container, and reloads only on a change', async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    db.environment.findMany.mockResolvedValue([
      env(1, 'my-shop'),
      env(2, 'blog-2222'),
      env(3, 'x'),
    ]);
    await syncSiteAddresses(run);
    expect(await file(1)).toBe(site('my-shop', 'dc-a'));
    expect(await file(2)).toBe(site('blog-2222', 'dc-b'));
    expect(run).toHaveBeenCalledTimes(1);
    expect(db.deployment.updateMany.mock.calls).toEqual([
      [{ where: { id: 10 }, data: { url: 'http://my-shop.localhost' } }],
    ]);

    await syncSiteAddresses(run);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('starts counting the visits of a site that was put online before', async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    await writeFile(join(sites, 'env-1.caddy'), site('shop-1111', 'dc-a', ''));
    db.environment.findMany.mockResolvedValue([env(1, 'shop-1111')]);
    await syncSiteAddresses(run);
    expect(await file(1)).toBe(site('shop-1111', 'dc-a'));
    expect(run).toHaveBeenCalledTimes(1);
    expect(db.deployment.updateMany).not.toHaveBeenCalled();
  });

  it('gives a name to a second project after the first one left it', async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    db.environment.findMany.mockResolvedValue([env(2, 'shop-1111'), env(1, 'blog-2222')]);
    await syncSiteAddresses(run);
    expect((await readdir(sites)).sort()).toEqual(['env-1.caddy', 'env-2.caddy']);
    expect(await file(1)).toBe(site('blog-2222', 'dc-a'));
    expect(await file(2)).toBe(site('shop-1111', 'dc-b'));
  });

  it('puts the files back when Caddy refuses them', async () => {
    const run = vi.fn().mockRejectedValue(new Error('no'));
    db.environment.findMany.mockResolvedValue([env(1, 'my-shop')]);
    await expect(syncSiteAddresses(run)).rejects.toThrow('no');
    expect(await file(1)).toBe(site('shop-1111', 'dc-a'));
    expect(db.deployment.updateMany).not.toHaveBeenCalled();
  });
});

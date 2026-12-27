import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dirs = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'domain-sync-'));
  process.env.CADDY_SITES_DIR = path.join(root, 'sites');
  return { sites: path.join(root, 'sites') };
});

const db = vi.hoisted(() => ({ domain: { findMany: vi.fn(), update: vi.fn() } }));
vi.mock('@/core/db', () => ({ prisma: db }));

const { checkCertificates, domainSite, syncDomainRoutes } =
  await import('@/worker/jobs/caddy-sync/domains');

const live = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  hostname: `d${id}.example.com`,
  redirectTo: null,
  projectId: 3,
  project: { userId: 7 },
  environmentId: 5,
  environment: { currentDeploymentId: 40, currentDeployment: { status: 'SUCCESS' } },
  ...over,
});

describe('custom domain routes (T40)', () => {
  beforeEach(() => vi.resetAllMocks());

  it('serves the live container over on-demand HTTPS, or redirects', () => {
    const site = domainSite({
      hostname: 'www.example.com',
      redirectTo: null,
      userId: 7,
      projectId: 3,
      environmentId: 5,
      liveDeploymentId: 40,
    });
    expect(site).toContain('www.example.com {');
    expect(site).toContain('on_demand');
    expect(site).toContain('reverse_proxy dc-p3-e5-d40:8080');
    expect(site).toContain('import usage u7-p3');

    const redirect = domainSite({
      hostname: 'www.example.com',
      redirectTo: 'example.com',
      userId: 7,
      projectId: 3,
      environmentId: 5,
      liveDeploymentId: 40,
    });
    expect(redirect).toContain('redir https://example.com{uri} permanent');

    expect(
      domainSite({
        hostname: 'x.example.com',
        redirectTo: null,
        userId: 7,
        projectId: 3,
        environmentId: 5,
        liveDeploymentId: null,
      }),
    ).toBeNull();
    expect(
      domainSite({
        hostname: 'bad host {',
        redirectTo: null,
        userId: 7,
        projectId: 3,
        environmentId: 5,
        liveDeploymentId: 40,
      }),
    ).toBeNull();
  });

  it('writes wanted files, removes deleted domains, and reloads only on a change', async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    db.domain.findMany.mockResolvedValue([live(1), live(2, { redirectTo: 'd1.example.com' })]);
    expect(await syncDomainRoutes(run)).toBe(true);
    expect((await readdir(dirs.sites)).sort()).toEqual(['domain-1.caddy', 'domain-2.caddy']);
    expect(run).toHaveBeenCalledTimes(1);

    // Nothing changed: no reload.
    expect(await syncDomainRoutes(run)).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);

    // Domain 2 deleted; an environment file is left alone.
    await writeFile(join(dirs.sites, 'env-5.caddy'), 'keep');
    db.domain.findMany.mockResolvedValue([live(1)]);
    expect(await syncDomainRoutes(run)).toBe(true);
    expect((await readdir(dirs.sites)).sort()).toEqual(['domain-1.caddy', 'env-5.caddy']);
    expect(await readFile(join(dirs.sites, 'domain-1.caddy'), 'utf8')).toContain('dc-p3-e5-d40');
  });

  it('marks a domain ACTIVE when HTTPS answers, FAILED after an hour without', async () => {
    const now = Date.parse('2026-12-25T12:00:00Z');
    db.domain.findMany.mockResolvedValue([
      { id: 1, hostname: 'ok.example.com', verifiedAt: new Date(now - 60_000) },
      { id: 2, hostname: 'new.example.com', verifiedAt: new Date(now - 60_000) },
      { id: 3, hostname: 'old.example.com', verifiedAt: new Date(now - 2 * 60 * 60 * 1000) },
    ]);
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((url) =>
        (url instanceof Request ? url.url : url.toString()).includes('ok.')
          ? Promise.resolve(new Response(null, { status: 404 }))
          : Promise.reject(new Error('tls')),
      );

    await checkCertificates(now);

    expect(db.domain.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { sslStatus: 'ACTIVE' },
    });
    expect(db.domain.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { sslStatus: 'FAILED' },
    });
    expect(db.domain.update).toHaveBeenCalledTimes(2);
    fetchMock.mockRestore();
  });
});

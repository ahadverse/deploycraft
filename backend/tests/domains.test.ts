import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';
import { checkRecords, requiredRecords, type Resolver } from '@/modules/domains/domains.dns';
import { normalizeHostname, zoneOf } from '@/modules/domains/domains.validation';

const db = vi.hoisted(() => ({
  project: { findUnique: vi.fn() },
  environment: { findUnique: vi.fn() },
  domain: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  $transaction: vi.fn(),
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const OWNER = 7;
const app = createApp();
const as = async (userId: number) => `token=${await jwtUtils.sign({ userId, role: 'USER' })}`;

describe('hostname rules (T50)', () => {
  it('trims, lowers and drops the trailing dot', () => {
    expect(normalizeHostname('  WWW.Example.COM. ', 'apps.test')).toBe('www.example.com');
  });

  it.each([
    ['', /Enter/],
    ['https://example.com', /without http/],
    ['example.com/path', /without http/],
    ['example.com:8080', /port/],
    ['*.example.com', /Wildcard/],
    ['localhost', /dot/],
    ['-bad.example.com', /not valid/],
    [`${'a'.repeat(64)}.com`, /not valid/],
    [`${'a.'.repeat(127)}com`, /253/],
    ['1.2.3.4', /IP/],
    ['apps.test', /platform/],
    ['site.apps.test', /platform/],
  ])('refuses %j', (input, message) => {
    expect(() => normalizeHostname(input, 'apps.test')).toThrow(message);
  });
});

const records = requiredRecords({
  hostname: 'www.example.com',
  verifyToken: 'tok',
  cnameTarget: 'site.apps.test',
  serverIp: '203.0.113.9',
  zone: 'example.com',
});
const notFound = () => Promise.reject(Object.assign(new Error('nope'), { code: 'ENOTFOUND' }));
const resolver = (over: Partial<Resolver>): Resolver => ({
  resolveTxt: notFound,
  resolveCname: notFound,
  resolve4: notFound,
  ...over,
});

describe('hosts to type at the DNS provider (T50)', () => {
  it.each([
    ['test.example.site', '_deploycraft.test', 'CNAME', 'test'],
    ['a.b.example.com', '_deploycraft.a.b', 'CNAME', 'a.b'],
    ['example.com', '_deploycraft', 'A', '@'],
    ['shop.example.com.bd', '_deploycraft.shop', 'CNAME', 'shop'],
    ['example.co.uk', '_deploycraft', 'A', '@'],
  ])('leaves the bought domain out for %s', (hostname, txtHost, type, host) => {
    const [txt, route] = requiredRecords({
      hostname,
      verifyToken: 'tok',
      cnameTarget: 'site.apps.test',
      serverIp: '203.0.113.9',
      zone: zoneOf(hostname),
    });
    expect(txt).toMatchObject({ host: txtHost, name: `_deploycraft.${hostname}` });
    expect(route).toMatchObject({ type, host, name: hostname });
  });
});

describe('DNS check (T50)', () => {
  afterEach(() => vi.useRealTimers());

  it('verifies when TXT and CNAME match', async () => {
    const result = await checkRecords(
      records,
      '203.0.113.9',
      resolver({
        resolveTxt: () => Promise.resolve([['deploycraft-verify=', 'tok']]),
        resolveCname: () => Promise.resolve(['Site.Apps.Test.']),
      }),
    );
    expect(result.verified).toBe(true);
    expect(result.records.map((r) => r.state)).toEqual(['ok', 'ok']);
  });

  it('accepts an A record with the server IP instead of the CNAME', async () => {
    const result = await checkRecords(
      records,
      '203.0.113.9',
      resolver({
        resolveTxt: () => Promise.resolve([['deploycraft-verify=tok']]),
        resolve4: () => Promise.resolve(['203.0.113.9']),
      }),
    );
    expect(result.verified).toBe(true);
  });

  it('reports missing and wrong records, one by one', async () => {
    const missing = await checkRecords(records, '203.0.113.9', resolver({}));
    expect(missing.verified).toBe(false);
    expect(missing.records.map((r) => r.state)).toEqual(['missing', 'missing']);

    const wrong = await checkRecords(
      records,
      '203.0.113.9',
      resolver({
        resolveTxt: () => Promise.resolve([['deploycraft-verify=other']]),
        resolveCname: () => Promise.resolve(['elsewhere.net']),
      }),
    );
    expect(wrong.records).toMatchObject([
      { state: 'wrong', found: ['deploycraft-verify=other'] },
      { state: 'wrong', found: ['elsewhere.net'] },
    ]);
  });

  it('treats a DNS timeout as "not found yet", not as a server error', async () => {
    vi.useFakeTimers();
    const pending = checkRecords(records, '203.0.113.9', {
      resolveTxt: () => new Promise(() => {}),
      resolveCname: () => Promise.reject(Object.assign(new Error('t'), { code: 'ETIMEOUT' })),
      resolve4: () => new Promise(() => {}),
    });
    await vi.advanceTimersByTimeAsync(11_000);
    const result = await pending;
    expect(result.verified).toBe(false);
    expect(result.records.map((r) => r.state)).toEqual(['missing', 'missing']);
  });
});

describe('domains API (T50)', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: 4,
    projectId: 3,
    environmentId: 5,
    hostname: 'www.example.com',
    redirectTo: null,
    verifyToken: 'tok',
    verifiedAt: null,
    sslStatus: 'PENDING',
    createdAt: new Date(),
    environment: { name: 'production' },
    project: { slug: 'site', userId: OWNER },
    ...over,
  });

  beforeEach(() => {
    vi.resetAllMocks();
    db.project.findUnique.mockResolvedValue({ userId: OWNER });
    db.environment.findUnique.mockResolvedValue({ projectId: 3 });
  });

  it('adds a domain with a long random token and returns its DNS records', async () => {
    db.domain.findUnique.mockResolvedValue(null);
    db.domain.create.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve(row(data)),
    );
    const res = await request(app)
      .post('/api/v1/projects/3/domains')
      .set('Cookie', await as(OWNER))
      .send({ hostname: 'WWW.example.com', environmentId: 5 })
      .expect(201);
    const data = (
      res.body as { data: { status: string; records: { type: string; value: string }[] } }
    ).data;
    expect(data.status).toBe('PENDING');
    expect(data.records.map((r) => r.type)).toEqual(['TXT', 'CNAME']);
    const created = db.domain.create.mock.calls[0]![0] as {
      data: { hostname: string; verifyToken: string };
    };
    expect(created.data.hostname).toBe('www.example.com');
    expect(created.data.verifyToken.length).toBeGreaterThanOrEqual(32);
  });

  it('refuses a hostname that any project already has', async () => {
    db.domain.findUnique.mockResolvedValue({ id: 9 });
    await request(app)
      .post('/api/v1/projects/3/domains')
      .set('Cookie', await as(OWNER))
      .send({ hostname: 'www.example.com', environmentId: 5 })
      .expect(409);
  });

  it('only redirects to another domain of the same project', async () => {
    const cookie = await as(OWNER);
    db.domain.findUnique.mockResolvedValue(row());
    await request(app)
      .patch('/api/v1/domains/4')
      .set('Cookie', cookie)
      .send({ redirectTo: 'www.example.com' })
      .expect(400);
    db.domain.findFirst.mockResolvedValue(null);
    await request(app)
      .patch('/api/v1/domains/4')
      .set('Cookie', cookie)
      .send({ redirectTo: 'example.com' })
      .expect(400);
    db.domain.findFirst.mockResolvedValue({ redirectTo: null });
    db.domain.count.mockResolvedValue(0);
    db.domain.update.mockResolvedValue(row({ redirectTo: 'example.com' }));
    await request(app)
      .patch('/api/v1/domains/4')
      .set('Cookie', cookie)
      .send({ redirectTo: 'example.com' })
      .expect(200);
  });

  it('clears redirects that pointed to a deleted domain', async () => {
    db.domain.findUnique.mockResolvedValue(row());
    await request(app)
      .delete('/api/v1/domains/4')
      .set('Cookie', await as(OWNER))
      .expect(204);
    expect(db.domain.updateMany).toHaveBeenCalledWith({
      where: { projectId: 3, redirectTo: 'www.example.com' },
      data: { redirectTo: null },
    });
  });

  it('lets Caddy issue a certificate only for a verified domain of an active project', async () => {
    db.domain.findUnique.mockResolvedValue({
      sslStatus: 'VERIFIED',
      project: { status: 'ACTIVE' },
    });
    await request(app).get('/internal/caddy/ask?domain=www.example.com').expect(200);
    db.domain.findUnique.mockResolvedValue({ sslStatus: 'PENDING', project: { status: 'ACTIVE' } });
    await request(app).get('/internal/caddy/ask?domain=www.example.com').expect(404);
    db.domain.findUnique.mockResolvedValue({
      sslStatus: 'ACTIVE',
      project: { status: 'SUSPENDED' },
    });
    await request(app).get('/internal/caddy/ask?domain=www.example.com').expect(404);
  });

  it('hides another user’s domain', async () => {
    db.domain.findUnique.mockResolvedValue(row());
    await request(app)
      .post('/api/v1/domains/4/verify')
      .set('Cookie', await as(OWNER + 1))
      .expect(404);
  });
});

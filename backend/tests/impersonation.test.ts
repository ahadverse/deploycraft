import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';
import type * as AuditModule from '@/modules/audit';

const ADMIN = 1;
const CUSTOMER = 5;

const db = vi.hoisted(() => ({ user: { findUnique: vi.fn() }, $transaction: vi.fn() }));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const audit = vi.hoisted(() => vi.fn());
vi.mock('@/modules/audit', async (original) => {
  const actual = await original<typeof AuditModule>();
  return { ...actual, AuditService: { ...actual.AuditService, createAuditLog: audit } };
});

const app = createApp();
const adminCookie = async () => `admin_token=${await jwtUtils.signAdmin(ADMIN)}`;

const ADMIN_ROW = {
  id: ADMIN,
  name: 'Ops',
  platformRole: 'SUPER_ADMIN',
  status: 'ACTIVE',
  adminPermission: null,
  adminCredential: { email: 'ops@example.com', passwordChangedAt: new Date(0) },
};
const CUSTOMER_ROW = {
  id: CUSTOMER,
  name: 'Ada',
  email: 'ada@example.com',
  platformRole: 'USER',
  githubId: null,
  googleId: null,
  avatar: null,
  status: 'ACTIVE',
  createdAt: new Date('2026-12-01'),
  plan: {
    id: 1,
    name: 'Free',
    maxProjects: 3,
    buildMinutes: 100,
    bandwidthGb: 10,
    memoryMb: 512,
    cpu: 1,
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  audit.mockResolvedValue(undefined);
  db.user.findUnique.mockImplementation(({ where }: { where: { id: number } }) =>
    Promise.resolve(where.id === ADMIN ? ADMIN_ROW : where.id === CUSTOMER ? CUSTOMER_ROW : null),
  );
});

const ticketFrom = (url: string) => new URL(url).searchParams.get('ticket') ?? '';
const startLink = async () => {
  const res = await request(app)
    .post(`/api/v1/admin/users/${CUSTOMER}/impersonate`)
    .set('Cookie', await adminCookie())
    .expect(200);
  return (res.body as { data: { url: string } }).data.url;
};
const sessionCookie = (res: request.Response) => {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return cookies.find((c) => c.startsWith('token='))?.split(';')[0];
};

describe('log in as user', () => {
  it('gives the admin a one-minute link to the user app and records it', async () => {
    const url = await startLink();
    expect(url.startsWith('http://localhost:3000/api/v1/auth/impersonate?ticket=')).toBe(true);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ADMIN,
        ownerId: CUSTOMER,
        action: 'LOGIN',
        resourceType: 'impersonation',
      }),
    );
  });

  it('refuses to open an admin account', async () => {
    await request(app)
      .post(`/api/v1/admin/users/${ADMIN}/impersonate`)
      .set('Cookie', await adminCookie())
      .expect(403);
  });

  it('trades the ticket once for a read-only session as the customer', async () => {
    const ticket = ticketFrom(await startLink());
    const res = await request(app).get(`/api/v1/auth/impersonate?ticket=${ticket}`).expect(302);
    expect(res.headers.location).toBe('http://localhost:3000/');
    const cookie = sessionCookie(res);
    expect(cookie).toBeDefined();
    const session = await jwtUtils.verify(cookie!.slice('token='.length));
    expect(session).toMatchObject({ userId: CUSTOMER, role: 'USER', impersonatorId: ADMIN });

    const again = await request(app).get(`/api/v1/auth/impersonate?ticket=${ticket}`).expect(302);
    expect(again.headers.location).toContain('/login?error=');
    expect(sessionCookie(again)).toBeUndefined();
  });

  it('shows who is viewing, and refuses changes', async () => {
    const token = await jwtUtils.sign(
      { userId: CUSTOMER, role: 'USER', impersonatorId: ADMIN },
      '1h',
    );
    const me = await request(app).get('/api/v1/me').set('Cookie', `token=${token}`).expect(200);
    expect((me.body as { data: { impersonatedBy: unknown } }).data.impersonatedBy).toMatchObject({
      id: ADMIN,
      name: 'Ops',
    });

    await request(app)
      .post('/api/v1/notifications')
      .set('Cookie', `token=${token}`)
      .send({})
      .expect(403);
    await request(app).post('/api/v1/auth/logout').set('Cookie', `token=${token}`).expect(204);
  });

  it('sends a bad ticket back to the login page', async () => {
    const res = await request(app).get('/api/v1/auth/impersonate?ticket=nope').expect(302);
    expect(res.headers.location).toContain('/login?error=');
  });
});

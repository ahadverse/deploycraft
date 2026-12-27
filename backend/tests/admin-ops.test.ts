import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import type { AdminSystemHealth } from '@deploycraft/shared';
import { jwtUtils } from '@/core/jwt';
import type * as QueueModule from '@/core/queue';

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  abuseReport: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), update: vi.fn() },
  deployment: { findMany: vi.fn(), count: vi.fn() },
}));
const ping = vi.hoisted(() => vi.fn());
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: ping }));

const queue = vi.hoisted(() => ({ queueHealth: vi.fn() }));
vi.mock('@/core/queue', async (original) => ({
  ...(await original<typeof QueueModule>()),
  queueHealth: queue.queueHealth,
}));

const ADMIN = 1;
const app = createApp();
const as = async (userId: number) => `admin_token=${await jwtUtils.signAdmin(userId)}`;
const caller = (role: 'SUPER_ADMIN' | 'SUB_ADMIN', areas: string[] = []) =>
  db.user.findUnique.mockResolvedValue({
    platformRole: role,
    status: 'ACTIVE',
    adminCredential: { email: 'admin@example.com', passwordChangedAt: new Date(0) },
    adminPermission: { areas },
  });

beforeEach(() => {
  vi.resetAllMocks();
  caller('SUPER_ADMIN');
});

describe('system health (T57)', () => {
  it('reports the database, Redis and queue counts', async () => {
    ping.mockResolvedValue(undefined);
    queue.queueHealth.mockResolvedValue({
      redis: { up: true, latencyMs: 1 },
      queues: [{ name: 'builds', waiting: 2, active: 1, failed: 0, delayed: 0 }],
    });
    const res = await request(app)
      .get('/api/v1/admin/system/health')
      .set('Cookie', await as(ADMIN))
      .expect(200);
    const { data } = res.body as { data: AdminSystemHealth };
    expect(data.database.up).toBe(true);
    expect(data.redis.up).toBe(true);
    expect(data.queues[0]).toMatchObject({ name: 'builds', waiting: 2 });
  });

  it('shows a database that is down instead of failing', async () => {
    ping.mockRejectedValue(new Error('connection refused'));
    queue.queueHealth.mockResolvedValue({
      redis: { up: false, latencyMs: null, error: 'down' },
      queues: [],
    });
    const res = await request(app)
      .get('/api/v1/admin/system/health')
      .set('Cookie', await as(ADMIN))
      .expect(200);
    expect((res.body as { data: AdminSystemHealth }).data.database).toMatchObject({
      up: false,
      error: 'connection refused',
    });
  });

  it('needs the system area for a sub-admin', async () => {
    caller('SUB_ADMIN', ['users']);
    await request(app)
      .get('/api/v1/admin/system/health')
      .set('Cookie', await as(ADMIN))
      .expect(403);
  });
});

describe('abuse reports (T57)', () => {
  it('lists reports filtered by status', async () => {
    db.abuseReport.findMany.mockResolvedValue([{ id: 5 }]);
    db.abuseReport.count.mockResolvedValue(1);
    const res = await request(app)
      .get('/api/v1/admin/reports?status=PENDING')
      .set('Cookie', await as(ADMIN))
      .expect(200);
    expect(db.abuseReport.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'PENDING' } }),
    );
    expect((res.body as { meta: { total: number } }).meta.total).toBe(1);
  });

  it('resolves a pending report with a note, and records who did it', async () => {
    db.abuseReport.findUnique.mockResolvedValue({ status: 'PENDING' });
    db.abuseReport.update.mockResolvedValue({ id: 5, status: 'RESOLVED' });
    await request(app)
      .post('/api/v1/admin/reports/5/resolve')
      .set('Cookie', await as(ADMIN))
      .send({ note: 'project disabled' })
      .expect(200);
    expect(db.abuseReport.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 5 },
        data: expect.objectContaining({
          status: 'RESOLVED',
          note: 'project disabled',
          resolvedById: ADMIN,
        }),
      }),
    );
  });

  it('dismisses without a note, but not twice', async () => {
    db.abuseReport.findUnique.mockResolvedValue({ status: 'PENDING' });
    db.abuseReport.update.mockResolvedValue({ id: 6, status: 'DISMISSED' });
    await request(app)
      .post('/api/v1/admin/reports/6/dismiss')
      .set('Cookie', await as(ADMIN))
      .expect(200);

    db.abuseReport.findUnique.mockResolvedValue({ status: 'DISMISSED' });
    await request(app)
      .post('/api/v1/admin/reports/6/dismiss')
      .set('Cookie', await as(ADMIN))
      .expect(409);
  });

  it('needs the reports area for a sub-admin', async () => {
    caller('SUB_ADMIN', ['system']);
    await request(app)
      .get('/api/v1/admin/reports')
      .set('Cookie', await as(ADMIN))
      .expect(403);
  });
});

describe('all deployments', () => {
  it("lists every user's deployments newest first", async () => {
    db.deployment.findMany.mockResolvedValue([{ id: 9 }, { id: 8 }]);
    db.deployment.count.mockResolvedValue(2);
    const res = await request(app)
      .get('/api/v1/admin/deployments')
      .set('Cookie', await as(ADMIN))
      .expect(200);
    expect(db.deployment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
    );
    expect((res.body as { meta: { total: number } }).meta.total).toBe(2);
  });

  it('filters by the project owner and status', async () => {
    db.deployment.findMany.mockResolvedValue([]);
    db.deployment.count.mockResolvedValue(0);
    await request(app)
      .get('/api/v1/admin/deployments?user=7&status=FAILED')
      .set('Cookie', await as(ADMIN))
      .expect(200);
    expect(db.deployment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'FAILED', project: { userId: 7 } } }),
    );
  });

  it('rejects an unknown sort field', async () => {
    await request(app)
      .get('/api/v1/admin/deployments?sort=secret')
      .set('Cookie', await as(ADMIN))
      .expect(400);
  });

  it('needs the projects area for a sub-admin', async () => {
    caller('SUB_ADMIN', ['users']);
    await request(app)
      .get('/api/v1/admin/deployments')
      .set('Cookie', await as(ADMIN))
      .expect(403);
  });
});

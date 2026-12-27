import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import type { AdminDashboard } from '@deploycraft/shared';
import { jwtUtils } from '@/core/jwt';

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), groupBy: vi.fn(), count: vi.fn() },
  project: { groupBy: vi.fn(), count: vi.fn(), findMany: vi.fn() },
  deployment: { groupBy: vi.fn(), count: vi.fn() },
  abuseReport: { count: vi.fn() },
  incident: { count: vi.fn() },
  plan: { findMany: vi.fn() },
  $queryRaw: vi.fn(),
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const app = createApp();
const cookie = async () => `admin_token=${await jwtUtils.signAdmin(1)}`;
const sql = (strings: TemplateStringsArray) => strings.join('?');

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-25T10:00:00Z'));
  db.user.findUnique.mockResolvedValue({
    platformRole: 'SUB_ADMIN',
    status: 'ACTIVE',
    adminCredential: { email: 'admin@example.com', passwordChangedAt: new Date(0) },
    adminPermission: { areas: [] },
  });
  db.user.groupBy.mockImplementation(({ by }: { by: string[] }) =>
    Promise.resolve(
      by[0] === 'status'
        ? [
            { status: 'ACTIVE', _count: { _all: 8 } },
            { status: 'SUSPENDED', _count: { _all: 2 } },
          ]
        : [{ planId: 1, _count: { _all: 10 } }],
    ),
  );
  db.user.count.mockResolvedValueOnce(4).mockResolvedValueOnce(2);
  db.project.groupBy.mockResolvedValue([{ status: 'ACTIVE', _count: { _all: 5 } }]);
  db.project.count.mockResolvedValue(1);
  db.project.findMany.mockResolvedValue([
    { id: 3, name: 'web', user: { name: 'Ada', email: null } },
  ]);
  db.deployment.groupBy.mockImplementation(
    ({ by, where }: { by: string[]; where: { status?: string } }) => {
      if (by[0] === 'status') {
        return Promise.resolve([
          { status: 'SUCCESS', _count: { _all: 6 } },
          { status: 'FAILED', _count: { _all: 2 } },
          { status: 'BUILDING', _count: { _all: 1 } },
        ]);
      }
      return Promise.resolve([
        { projectId: 3, _count: { _all: where.status === 'FAILED' ? 2 : 9 } },
      ]);
    },
  );
  db.deployment.count.mockResolvedValue(3);
  db.abuseReport.count.mockResolvedValue(1);
  db.incident.count.mockResolvedValue(0);
  db.plan.findMany.mockResolvedValue([{ id: 1, name: 'Free' }]);
  db.$queryRaw.mockImplementation((strings: TemplateStringsArray) => {
    const text = sql(strings);
    if (text.includes('FROM deployments')) {
      return Promise.resolve([
        { day: '2026-12-25', status: 'SUCCESS', count: 6 },
        { day: '2026-12-24', status: 'FAILED', count: 2 },
        { day: '2026-12-24', status: 'BUILDING', count: 1 },
      ]);
    }
    if (text.includes('FROM users')) return Promise.resolve([{ day: '2026-12-23', count: 4 }]);
    return Promise.resolve([]);
  });
});

afterEach(() => vi.useRealTimers());

describe('admin dashboard', () => {
  it('sums the platform and fills every day of the window', async () => {
    const res = await request(app)
      .get('/api/v1/admin/dashboard?days=7')
      .set('Cookie', await cookie())
      .expect(200);
    const { data } = res.body as { data: AdminDashboard };

    expect(data.since).toBe('2026-12-19T00:00:00.000Z');
    expect(data.daily).toHaveLength(7);
    expect(data.daily.at(-1)).toMatchObject({ date: '2026-12-25', succeeded: 6 });
    expect(data.daily.at(-2)).toMatchObject({ date: '2026-12-24', failed: 2, other: 1 });
    expect(data.daily.find((d) => d.date === '2026-12-23')?.signups).toBe(4);
    expect(data.users).toMatchObject({
      total: 10,
      active: 8,
      suspended: 2,
      new: 4,
      previousNew: 2,
    });
    expect(data.deployments).toMatchObject({
      total: 9,
      succeeded: 6,
      failed: 2,
      inProgress: 1,
      successRate: 0.75,
    });
    expect(data.usersByPlan).toEqual([{ planId: 1, plan: 'Free', count: 10 }]);
    expect(data.topProjects).toEqual([
      { id: 3, name: 'web', owner: 'Ada', deployments: 9, failed: 2 },
    ]);
  });

  it('accepts only 7, 30 or 90 days', async () => {
    await request(app)
      .get('/api/v1/admin/dashboard?days=12')
      .set('Cookie', await cookie())
      .expect(400);
  });

  it('needs an admin session', async () => {
    await request(app).get('/api/v1/admin/dashboard').expect(401);
  });
});

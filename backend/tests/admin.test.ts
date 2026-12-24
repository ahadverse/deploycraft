import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';
import { hashPassword } from '@/core/password';

const db = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  project: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() },
  adminPermission: { findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
  adminCredential: { findUnique: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
  plan: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  $transaction: vi.fn(),
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const ADMIN = 1;
const app = createApp();
/** An admin session cookie, as the admin login sets it. */
const as = async (userId: number) => `admin_token=${await jwtUtils.signAdmin(userId)}`;
const credential = (extra: Record<string, unknown> = {}) => ({
  email: 'admin@example.com',
  passwordChangedAt: new Date(0),
  ...extra,
});
const SUPER = { platformRole: 'SUPER_ADMIN', status: 'ACTIVE', adminCredential: credential() };

/** The guard reads the caller first; other lookups get `target`. */
const users = (caller: Record<string, unknown>, target?: Record<string, unknown>) => {
  db.user.findUnique.mockImplementation(({ where }: { where: { id: number } }) =>
    Promise.resolve(where.id === ADMIN ? caller : (target ?? null)),
  );
};

beforeEach(() => {
  vi.resetAllMocks();
  users(SUPER);
});

describe('admin sign-in is separate from the user login', () => {
  const PASSWORD = 'correct horse battery';
  let stored: Record<string, unknown>;

  beforeEach(async () => {
    stored = {
      userId: ADMIN,
      email: 'admin@example.com',
      passwordHash: await hashPassword(PASSWORD),
      failedAttempts: 0,
      lockedUntil: null,
    };
    db.adminCredential.findUnique.mockImplementation(({ where }: { where: { email?: string } }) =>
      Promise.resolve(where.email === 'admin@example.com' ? stored : null),
    );
  });

  it('refuses a user login token, even for a super admin', async () => {
    const userToken = await jwtUtils.sign({ userId: ADMIN, role: 'SUPER_ADMIN' });
    await request(app).get('/api/v1/admin/me').set('Cookie', `token=${userToken}`).expect(401);
    await request(app)
      .get('/api/v1/admin/me')
      .set('Cookie', `admin_token=${userToken}`)
      .expect(401);
  });

  it('never lets an admin session act as a user session', async () => {
    const adminToken = await jwtUtils.signAdmin(ADMIN);
    await request(app).get('/api/v1/me').set('Cookie', `token=${adminToken}`).expect(401);
  });

  it('signs in with email and password into an admin-only cookie', async () => {
    const res = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: ' Admin@Example.com ', password: PASSWORD })
      .expect(200);
    expect((res.body as { data: unknown }).data).toMatchObject({
      id: ADMIN,
      email: 'admin@example.com',
      role: 'SUPER_ADMIN',
    });
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/^admin_token=/);
    expect(cookie).toMatch(/Path=\/api\/v1\/admin/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(db.adminCredential.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ failedAttempts: 0 }) as unknown }),
    );
  });

  it('gives the same answer for a wrong email and a wrong password', async () => {
    const wrongEmail = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'nobody@example.com', password: PASSWORD })
      .expect(401);
    const wrongPassword = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'admin@example.com', password: 'wrong password' })
      .expect(401);
    expect(wrongEmail.body).toEqual(wrongPassword.body);
    expect(db.adminCredential.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { failedAttempts: 1, lockedUntil: null } }),
    );
  });

  it('locks the account after repeated wrong passwords', async () => {
    stored.failedAttempts = 4;
    await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'admin@example.com', password: 'wrong password' })
      .expect(401);
    expect(db.adminCredential.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { failedAttempts: 0, lockedUntil: expect.any(Date) as Date },
      }),
    );

    stored.lockedUntil = new Date(Date.now() + 10 * 60_000);
    await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'admin@example.com', password: PASSWORD })
      .expect(429);
  });

  it('refuses an account that is no longer an admin, even with the right password', async () => {
    users({ platformRole: 'USER', status: 'ACTIVE', adminCredential: credential() });
    await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'admin@example.com', password: PASSWORD })
      .expect(403);
  });

  it('ends older sessions once the password changes', async () => {
    const cookie = await as(ADMIN);
    users({
      ...SUPER,
      adminCredential: credential({ passwordChangedAt: new Date(Date.now() + 5_000) }),
    });
    await request(app).get('/api/v1/admin/me').set('Cookie', cookie).expect(401);
  });

  it('signs out by clearing the admin cookie', async () => {
    const res = await request(app).post('/api/v1/admin/auth/logout').expect(204);
    expect(String(res.headers['set-cookie'])).toMatch(/^admin_token=;/);
  });
});

describe('admin users and projects (T28)', () => {
  it('lists users with search and status', async () => {
    db.user.findMany.mockResolvedValue([{ id: 5 }]);
    db.user.count.mockResolvedValue(1);
    const res = await request(app)
      .get('/api/v1/admin/users?search=ali&status=ACTIVE&page=1')
      .set('Cookie', await as(ADMIN))
      .expect(200);
    expect(res.body).toMatchObject({ data: [{ id: 5 }], meta: { total: 1 } });
    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'ACTIVE',
          OR: expect.any(Array) as unknown,
        }) as unknown,
      }),
    );
  });

  it('ends the session of an account that is no longer an admin', async () => {
    users({ platformRole: 'USER', status: 'ACTIVE', adminCredential: credential() });
    await request(app)
      .get('/api/v1/admin/users')
      .set('Cookie', await as(ADMIN))
      .expect(401);
    expect(db.user.findMany).not.toHaveBeenCalled();
  });

  it('suspends with a reason, and unsuspends', async () => {
    const cookie = await as(ADMIN);
    users(SUPER, { id: 5, platformRole: 'USER', status: 'ACTIVE' });
    await request(app)
      .post('/api/v1/admin/users/5/suspend')
      .set('Cookie', cookie)
      .send({})
      .expect(400);
    await request(app)
      .post('/api/v1/admin/users/5/suspend')
      .set('Cookie', cookie)
      .send({ reason: 'spam' })
      .expect(200);
    expect(db.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'SUSPENDED', suspendedReason: 'spam' } }),
    );

    users(SUPER, { id: 5, platformRole: 'USER', status: 'SUSPENDED' });
    await request(app).post('/api/v1/admin/users/5/unsuspend').set('Cookie', cookie).expect(200);
    expect(db.user.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { status: 'ACTIVE', suspendedReason: null } }),
    );
  });

  it('never suspends yourself or a super admin', async () => {
    const cookie = await as(ADMIN);
    await request(app)
      .post(`/api/v1/admin/users/${ADMIN}/suspend`)
      .set('Cookie', cookie)
      .send({ reason: 'x' })
      .expect(403);
    users(SUPER, { id: 6, platformRole: 'SUPER_ADMIN', status: 'ACTIVE' });
    await request(app)
      .post('/api/v1/admin/users/6/suspend')
      .set('Cookie', cookie)
      .send({ reason: 'x' })
      .expect(403);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('disables and enables a project', async () => {
    const cookie = await as(ADMIN);
    db.project.findUnique.mockResolvedValue({ status: 'ACTIVE' });
    await request(app).post('/api/v1/admin/projects/3/disable').set('Cookie', cookie).expect(200);
    expect(db.project.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 3 }, data: { status: 'SUSPENDED' } }),
    );
    db.project.findUnique.mockResolvedValue({ status: 'SUSPENDED' });
    await request(app).post('/api/v1/admin/projects/3/enable').set('Cookie', cookie).expect(200);
    expect(db.project.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { status: 'ACTIVE' } }),
    );
  });
});

const SUB = {
  platformRole: 'SUB_ADMIN',
  status: 'ACTIVE',
  adminPermission: { areas: ['projects'] },
  adminCredential: credential({ email: 'sub@example.com' }),
};

describe('sub-admins (T43)', () => {
  it('lets a sub-admin into their areas only', async () => {
    users({ name: 'Sub', ...SUB });
    const cookie = await as(ADMIN);
    db.project.findMany.mockResolvedValue([]);
    db.project.count.mockResolvedValue(0);
    await request(app).get('/api/v1/admin/projects').set('Cookie', cookie).expect(200);
    await request(app).get('/api/v1/admin/users').set('Cookie', cookie).expect(403);
    await request(app).get('/api/v1/admin/sub-admins').set('Cookie', cookie).expect(403);
    const me = await request(app).get('/api/v1/admin/me').set('Cookie', cookie).expect(200);
    expect((me.body as { data: unknown }).data).toEqual({
      id: ADMIN,
      name: 'Sub',
      email: 'sub@example.com',
      role: 'SUB_ADMIN',
      permissions: ['projects'],
    });
  });

  it('creates a separate admin account with its own password, and removes it', async () => {
    const cookie = await as(ADMIN);
    db.plan.findFirst.mockResolvedValue({ id: 1 });
    db.user.create.mockResolvedValue({ id: 5 });
    db.user.findUniqueOrThrow.mockResolvedValue({
      id: 5,
      name: 'Rina',
      adminPermission: { areas: ['users'] },
      adminCredential: { email: 'rina@example.com', lastLoginAt: null },
    });
    const body = {
      name: 'Rina',
      email: 'Rina@Example.com',
      password: 'a long enough password',
      permissions: ['users', 'users'],
    };
    const res = await request(app)
      .post('/api/v1/admin/sub-admins')
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    expect((res.body as { data: unknown }).data).toMatchObject({
      email: 'rina@example.com',
      permissions: ['users'],
    });
    const created = db.user.create.mock.calls[0]?.[0] as {
      data: {
        platformRole: string;
        adminCredential: { create: { email: string; passwordHash: string } };
      };
    };
    expect(created.data.platformRole).toBe('SUB_ADMIN');
    expect(created.data.adminCredential.create.email).toBe('rina@example.com');
    expect(created.data.adminCredential.create.passwordHash).toMatch(/^scrypt\$/);

    await request(app)
      .post('/api/v1/admin/sub-admins')
      .set('Cookie', cookie)
      .send({ ...body, password: 'short' })
      .expect(400);
    await request(app)
      .post('/api/v1/admin/sub-admins')
      .set('Cookie', cookie)
      .send({ ...body, permissions: ['billing'] })
      .expect(400);

    users(SUPER, { platformRole: 'SUB_ADMIN', adminCredential: { userId: 5 } });
    await request(app).delete('/api/v1/admin/sub-admins/5').set('Cookie', cookie).expect(204);
    expect(db.$transaction).toHaveBeenCalled();
    expect(db.adminCredential.deleteMany).toHaveBeenCalledWith({ where: { userId: 5 } });
  });

  it('sets a new password for a sub-admin, which ends their sessions', async () => {
    const cookie = await as(ADMIN);
    users(SUPER, { platformRole: 'SUB_ADMIN', adminCredential: { userId: 5 } });
    db.user.findUniqueOrThrow.mockResolvedValue({
      id: 5,
      adminPermission: null,
      adminCredential: null,
    });
    await request(app)
      .patch('/api/v1/admin/sub-admins/5')
      .set('Cookie', cookie)
      .send({ password: 'another long password' })
      .expect(200);
    expect(db.adminCredential.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 5 },
        data: expect.objectContaining({ passwordChangedAt: expect.any(Date) as Date }) as unknown,
      }),
    );
    await request(app)
      .patch('/api/v1/admin/sub-admins/5')
      .set('Cookie', cookie)
      .send({})
      .expect(400);
  });
});

describe('plans (T45)', () => {
  const plan = {
    id: 2,
    name: 'Pro',
    maxProjects: 10,
    buildMinutes: 500,
    bandwidthGb: 100,
    memoryMb: 512,
    cpu: '1.00',
    _count: { users: 0 },
  };

  it('creates a plan with positive limits', async () => {
    const cookie = await as(ADMIN);
    db.plan.create.mockResolvedValue(plan);
    const body = {
      name: 'Pro',
      maxProjects: 10,
      buildMinutes: 500,
      bandwidthGb: 100,
      memoryMb: 512,
      cpu: 1,
    };
    const res = await request(app)
      .post('/api/v1/admin/plans')
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    expect((res.body as { data: unknown }).data).toMatchObject({ name: 'Pro', cpu: 1, users: 0 });
    await request(app)
      .post('/api/v1/admin/plans')
      .set('Cookie', cookie)
      .send({ ...body, maxProjects: 0 })
      .expect(400);
  });

  it('refuses to delete a plan that users are on', async () => {
    const cookie = await as(ADMIN);
    db.plan.findUnique.mockResolvedValue({ _count: { users: 3 } });
    await request(app).delete('/api/v1/admin/plans/2').set('Cookie', cookie).expect(409);
    expect(db.plan.delete).not.toHaveBeenCalled();
    db.plan.findUnique.mockResolvedValue({ _count: { users: 0 } });
    await request(app).delete('/api/v1/admin/plans/2').set('Cookie', cookie).expect(204);
  });
});

import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';
import { assertOwnership, checkAuth } from '@/modules/auth';

const db = vi.hoisted(() => ({
  plan: { findUnique: vi.fn() },
  user: { findUnique: vi.fn(), upsert: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const cookie = async (role: 'USER' | 'SUB_ADMIN') =>
  `token=${await jwtUtils.sign({ userId: 7, role })}`;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('GitHub login (T05)', () => {
  it('redirects to GitHub with a state cookie', async () => {
    const res = await request(createApp()).get('/api/v1/auth/github').expect(302);
    const state = new URL(res.headers.location!).searchParams.get('state');
    expect(res.headers['set-cookie']?.[0]).toContain(`oauth_state=${state}`);
  });

  it('refuses a callback whose state does not match the cookie', async () => {
    await request(createApp())
      .get('/api/v1/auth/github/callback?code=c&state=forged')
      .set('Cookie', 'oauth_state=real')
      .expect(400);
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it('creates the user and sets an httpOnly token cookie', async () => {
    const github = vi.fn((url: string) =>
      Promise.resolve(
        Response.json(
          url.endsWith('/access_token')
            ? { access_token: 'gho_x' }
            : { id: 99, name: 'A', email: 'a@example.com', avatar_url: null },
        ),
      ),
    );
    vi.stubGlobal('fetch', github);
    db.plan.findUnique.mockResolvedValue({ id: 1 });
    db.user.upsert.mockResolvedValue({
      id: 7,
      githubId: 99n,
      platformRole: 'USER',
      plan: { cpu: 0.5 },
    });

    const res = await request(createApp())
      .get('/api/v1/auth/github/callback?code=c&state=s')
      .set('Cookie', 'oauth_state=s')
      .expect(302);
    expect(res.headers.location).toBe('http://localhost:3000');
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.find((c) => c.startsWith('token='))).toContain('HttpOnly');
  });

  it('needs a login for /me and logout', async () => {
    const app = createApp();
    await request(app).get('/api/v1/me').expect(401);
    await request(app).post('/api/v1/auth/logout').expect(401);
    await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', await cookie('USER'))
      .expect(204);
  });
});

describe('RBAC (T06)', () => {
  const run = async (middleware: ReturnType<typeof checkAuth>, token?: string) => {
    const next = vi.fn<(error?: { status: number }) => void>();
    await middleware({ cookies: { token } } as never, {} as never, next as never);
    return next.mock.calls[0]?.[0]?.status ?? 200;
  };
  const token = (role: 'USER' | 'SUB_ADMIN') => jwtUtils.sign({ userId: 7, role });

  it('lets only the listed roles through', async () => {
    const adminOnly = checkAuth('SUPER_ADMIN', 'SUB_ADMIN');
    expect(await run(adminOnly)).toBe(401);
    expect(await run(adminOnly, 'forged.token.value')).toBe(401);
    expect(await run(adminOnly, await token('USER'))).toBe(403);
    expect(await run(adminOnly, await token('SUB_ADMIN'))).toBe(200);
  });

  it("answers 404 for another user's resource, except to a super admin", () => {
    expect(() => assertOwnership({ userId: 7, role: 'USER' }, 7)).not.toThrow();
    expect(() => assertOwnership({ userId: 7, role: 'USER' }, 8)).toThrow('Resource not found');
    expect(() => assertOwnership({ userId: 7, role: 'SUB_ADMIN' }, 8)).toThrow();
    expect(() => assertOwnership({ userId: 7, role: 'SUPER_ADMIN' }, 8)).not.toThrow();
    expect(() => assertOwnership(undefined, 7)).toThrow('Login required');
  });
});

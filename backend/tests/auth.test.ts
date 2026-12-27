import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';
import { assertOwnership, AuthService, checkAuth } from '@/modules/auth';

const db = vi.hoisted(() => ({
  plan: { findUnique: vi.fn() },
  user: { findUnique: vi.fn(), upsert: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const cookie = async (role: 'USER' | 'SUB_ADMIN') =>
  `token=${await jwtUtils.sign({ userId: 7, role })}`;

afterEach(() => {
  vi.restoreAllMocks();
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

describe('Google login', () => {
  it('redirects to Google with a state cookie', async () => {
    vi.spyOn(AuthService, 'buildGoogleAuthUrl').mockReturnValue({
      url: 'https://accounts.google.com/o/oauth2/v2/auth?state=secure-state',
      state: 'secure-state',
      nonce: 'secure-nonce',
    });

    const res = await request(createApp()).get('/api/v1/auth/google').expect(302);
    expect(res.headers.location).toContain('accounts.google.com');
    expect(res.headers['set-cookie']?.[0]).toContain('google_oauth_state=secure-state');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(res.headers['set-cookie']?.[1]).toContain('google_oauth_nonce=secure-nonce');
  });

  it('rejects callbacks with a mismatched state', async () => {
    await request(createApp())
      .get('/api/v1/auth/google/callback?code=c&state=forged')
      .set('Cookie', 'google_oauth_state=real')
      .expect(400);
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it('creates a session after a valid Google callback', async () => {
    vi.spyOn(AuthService, 'loginWithGoogle').mockResolvedValue({
      token: 'signed-session',
      user: {
        id: 7,
        githubId: null,
        googleConnected: true,
        name: 'Google User',
        email: 'google@example.com',
        avatar: null,
        platformRole: 'USER',
        status: 'ACTIVE',
        plan: {
          id: 1,
          name: 'Free',
          maxProjects: 3,
          buildMinutes: 300,
          bandwidthGb: 10,
          memoryMb: 512,
          cpu: 0.5,
        },
        createdAt: new Date(),
      },
    });

    const res = await request(createApp())
      .get('/api/v1/auth/google/callback?code=google-code&state=valid-state')
      .set('Cookie', 'google_oauth_state=valid-state; google_oauth_nonce=valid-nonce')
      .expect(302);

    expect(AuthService.loginWithGoogle).toHaveBeenCalledWith('google-code', 'valid-nonce');
    expect(res.headers.location).toBe('http://localhost:3000');
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.find((cookie) => cookie.startsWith('token='))).toContain('HttpOnly');
  });

  it('links the Google account to the signed-in user when that is what they asked for', async () => {
    const login = vi.spyOn(AuthService, 'loginWithGoogle');
    const connect = vi.spyOn(AuthService, 'connectGoogle').mockResolvedValue(undefined);
    const session = `token=${await jwtUtils.sign({ userId: 7, role: 'USER' })}`;
    const callback = '/api/v1/auth/google/callback?code=google-code&state=valid-state';
    const cookies = [
      'google_oauth_state=valid-state',
      'google_oauth_nonce=valid-nonce',
      'google_oauth_connect=%2Fsettings',
    ];
    const res = await request(createApp())
      .get(callback)
      .set('Cookie', [...cookies, session].join('; '))
      .expect(302);
    expect(connect).toHaveBeenCalledWith(7, 'google-code', 'valid-nonce');
    expect(res.headers.location).toBe('http://localhost:3000/settings?google=connected');

    // Signed out meanwhile: nothing is linked, and nobody is signed in by it either.
    const out = await request(createApp())
      .get(callback)
      .set('Cookie', cookies.join('; '))
      .expect(302);
    expect(out.headers.location).toContain('/login?error=');
    expect(connect).toHaveBeenCalledTimes(1);
    expect(login).not.toHaveBeenCalled();
  });

  it('goes back to the login page with the reason when Google sign-in fails', async () => {
    vi.spyOn(AuthService, 'loginWithGoogle').mockRejectedValue(new Error('internal detail'));
    const res = await request(createApp())
      .get('/api/v1/auth/google/callback?code=c&state=s')
      .set('Cookie', 'google_oauth_state=s; google_oauth_nonce=n')
      .expect(302);
    expect(new URL(res.headers.location!).searchParams.get('error')).toBe('Google sign-in failed');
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

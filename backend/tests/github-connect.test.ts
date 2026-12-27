import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';

const db = vi.hoisted(() => ({
  plan: { findUnique: vi.fn() },
  user: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() },
  usageDaily: { updateMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const ME = 7;
const app = createApp();
const session = async (impersonatorId?: number) =>
  `token=${await jwtUtils.sign({ userId: ME, role: 'USER', ...(impersonatorId ? { impersonatorId } : {}) })}`;
const cookies = (res: request.Response) => (res.headers['set-cookie'] ?? []) as unknown as string[];

const github = (body: Record<string, unknown> = { access_token: 'gho_x' }) =>
  vi.fn((url: string) =>
    Promise.resolve(
      Response.json(
        url.endsWith('/access_token')
          ? body
          : { id: 99, name: 'Octo', email: 'octo@example.com', avatar_url: 'https://a/x.png' },
      ),
    ),
  );

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('connect GitHub to a signed-in account', () => {
  it('starts only for a signed-in user, and remembers where to go back', async () => {
    const res = await request(app)
      .get('/api/v1/auth/github?connect=1&next=/projects/new')
      .set('Cookie', await session())
      .expect(302);
    expect(res.headers.location).toContain('https://github.com/login/oauth/authorize');
    expect(cookies(res).find((c) => c.startsWith('oauth_connect='))).toContain(
      'oauth_connect=%2Fprojects%2Fnew',
    );
  });

  it('sends a visitor without a session (or a read-only one) to the login page', async () => {
    for (const cookie of ['', await session(1)]) {
      const res = await request(app)
        .get('/api/v1/auth/github?connect=1')
        .set('Cookie', cookie)
        .expect(302);
      expect(res.headers.location).toMatch(/^http:\/\/localhost:3000\/login\?error=/);
      expect(cookies(res).some((c) => c.startsWith('oauth_connect='))).toBe(false);
    }
  });

  it('links the GitHub account and keeps the profile the user already has', async () => {
    vi.stubGlobal('fetch', github());
    db.user.findUnique.mockImplementation(({ where }: { where: { id?: number } }) =>
      Promise.resolve(
        where.id === ME
          ? { githubId: null, name: 'Ada', email: 'ada@gmail.com', avatar: null }
          : null,
      ),
    );
    const res = await request(app)
      .get('/api/v1/auth/github/callback?code=c&state=s')
      .set(
        'Cookie',
        ['oauth_state=s', 'oauth_connect=%2Fprojects%2Fnew', await session()].join('; '),
      )
      .expect(302);
    expect(res.headers.location).toBe('http://localhost:3000/projects/new?github=connected');
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: ME },
      data: { githubId: 99n, name: 'Ada', email: 'ada@gmail.com', avatar: 'https://a/x.png' },
    });
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  /** Another account that signed in with the same GitHub account. */
  const used = {
    id: 12,
    githubId: 99n,
    googleId: null,
    status: 'ACTIVE',
    platformRole: 'USER',
    plan: { name: 'Free' },
    _count: { projects: 1 },
  };

  it('takes it from an account that was made by signing in and holds nothing', async () => {
    vi.stubGlobal('fetch', github());
    db.user.findUnique.mockImplementation(({ where }: { where: { id?: number } }) =>
      Promise.resolve(
        where.id === ME
          ? { githubId: null, name: 'Ada', email: null, avatar: null }
          : { ...used, _count: { projects: 0 } },
      ),
    );
    const res = await request(app)
      .get('/api/v1/auth/github/callback?code=c&state=s')
      .set('Cookie', ['oauth_state=s', 'oauth_connect=%2Fsettings', await session()].join('; '))
      .expect(302);
    expect(res.headers.location).toBe('http://localhost:3000/settings?github=connected');
    expect(db.user.update.mock.calls.map(([args]) => args as unknown)).toMatchObject([
      { where: { id: 12 }, data: { githubId: null, status: 'SUSPENDED' } },
      { where: { id: ME }, data: { githubId: 99n } },
    ]);
    // What it used counts for the account that goes on.
    expect(db.usageDaily.updateMany).toHaveBeenCalledWith({
      where: { userId: 12 },
      data: { userId: ME },
    });
  });

  it('refuses a GitHub account that another user already has', async () => {
    vi.stubGlobal('fetch', github());
    db.user.findUnique.mockImplementation(({ where }: { where: { id?: number } }) =>
      Promise.resolve(
        where.id === ME ? { githubId: null, name: null, email: null, avatar: null } : used,
      ),
    );
    const res = await request(app)
      .get('/api/v1/auth/github/callback?code=c&state=s')
      .set('Cookie', ['oauth_state=s', 'oauth_connect=%2Fsettings', await session()].join('; '))
      .expect(302);
    const location = new URL(res.headers.location!);
    expect(location.pathname).toBe('/settings');
    expect(location.searchParams.get('github_error')).toContain('another DeployCraft account');
    expect(db.user.update).not.toHaveBeenCalled();
  });
});

describe('GitHub sign-in errors', () => {
  it('go back to the login page with a message instead of raw JSON', async () => {
    vi.stubGlobal('fetch', github({ error: 'bad_verification_code' }));
    const res = await request(app)
      .get('/api/v1/auth/github/callback?code=c&state=s')
      .set('Cookie', 'oauth_state=s')
      .expect(302);
    const location = new URL(res.headers.location!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('error')).toBe('GitHub OAuth failed: bad_verification_code');
  });
});

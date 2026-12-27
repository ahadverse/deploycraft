import { jwtVerify } from 'jose';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { getInstallationToken, listInstallationRepos } from '@/core/github/app';

// A throwaway key in the PKCS#1 form GitHub hands out, set before the config loads.
const { publicKey } = await vi.hoisted(async () => {
  const { generateKeyPairSync } = await import('node:crypto');
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GITHUB_APP_ID = '12345';
  process.env.GITHUB_APP_PRIVATE_KEY = pair.privateKey
    .export({ type: 'pkcs1', format: 'pem' })
    .toString()
    .replaceAll('\n', '\\n');
  return pair;
});

afterAll(() => vi.unstubAllGlobals());

describe('installation token (T08)', () => {
  it('signs as the app, then reuses the token', async () => {
    const github = vi.fn(
      (_url: string, _init: { method: string; headers: Record<string, string> }) =>
        Promise.resolve(
          Response.json(
            {
              token: 'ghs_test',
              expires_at: new Date(Date.now() + 3_600_000).toISOString(),
              permissions: {},
            },
            { status: 201 },
          ),
        ),
    );
    vi.stubGlobal('fetch', github);

    expect(await getInstallationToken(42)).toBe('ghs_test');
    expect(await getInstallationToken(42)).toBe('ghs_test');
    expect(github).toHaveBeenCalledTimes(1);

    const [url, init] = github.mock.calls[0]!;
    expect(url).toBe('https://api.github.com/app/installations/42/access_tokens');
    expect(init.method).toBe('POST');
    const jwt = init.headers.authorization!.replace(/^bearer /i, '');
    const { payload } = await jwtVerify(jwt, publicKey, { algorithms: ['RS256'] });
    expect(String(payload.iss)).toBe('12345');
  });
});

describe('installation repositories', () => {
  it('reads every page, not only the first hundred', async () => {
    const names = Array.from({ length: 230 }, (_, i) => `octo/repo-${i + 1}`);
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.endsWith('/access_tokens')) {
          const expires_at = new Date(Date.now() + 3_600_000).toISOString();
          return Promise.resolve(
            Response.json({ token: 'ghs_test', expires_at, permissions: {} }, { status: 201 }),
          );
        }
        const page = Number(new URL(url).searchParams.get('page'));
        const repositories = names.slice((page - 1) * 100, page * 100).map((full_name, id) => ({
          id,
          full_name,
          private: false,
          default_branch: 'main',
        }));
        return Promise.resolve(Response.json({ total_count: names.length, repositories }));
      }),
    );

    const repos = await listInstallationRepos(43);
    expect(repos.map((repo) => repo.fullName)).toEqual(names);
  });
});

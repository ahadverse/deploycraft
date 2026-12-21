import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

const db = vi.hoisted(() => ({
  plan: { findUnique: vi.fn() },
  user: { upsert: vi.fn() },
}));

vi.mock('@/core/config', () => ({
  config: {
    JWT_SECRET: 'google-oauth-test-secret-with-at-least-32-bytes',
    GOOGLE_CLIENT_ID: 'google-client-id',
    GOOGLE_CLIENT_SECRET: 'google-client-secret',
    GOOGLE_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/google/callback',
  },
}));
vi.mock('@/core/db', () => ({ prisma: db }));

import { AuthService } from '@/modules/auth';

let publicJwk: Awaited<ReturnType<typeof exportJWK>>;
let makeIdToken: (emailVerified: boolean) => Promise<string>;
let emailVerified = true;
let nonce = 'expected-google-nonce';

const getRequestUrl = (input: string | URL | Request) =>
  input instanceof Request ? input.url : input instanceof URL ? input.href : input;

const stubGoogleFetch = () => {
  vi.stubGlobal('fetch', async (input: string | URL | Request): Promise<Response> => {
    const url = getRequestUrl(input);
    if (url === 'https://oauth2.googleapis.com/token') {
      return Response.json({ id_token: await makeIdToken(emailVerified) });
    }
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        headers: {
          'cache-control': 'public, max-age=3600',
          'content-type': 'application/json',
        },
      });
    }
    return new Response(null, { status: 404 });
  });
};

beforeAll(async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  publicJwk = {
    ...(await exportJWK(publicKey)),
    kid: 'google-test-key',
    alg: 'RS256',
    use: 'sig',
  };
  makeIdToken = async (verified) =>
    new SignJWT({
      email: 'google@example.com',
      email_verified: verified,
      name: 'Google User',
      picture: 'https://example.com/avatar.png',
      nonce,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'google-test-key' })
      .setIssuer('https://accounts.google.com')
      .setAudience('google-client-id')
      .setSubject('google-subject-123')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  emailVerified = true;
  nonce = 'expected-google-nonce';
});

describe('Google OAuth service', () => {
  it('creates a Free user only from a valid, verified Google identity token', async () => {
    stubGoogleFetch();
    db.plan.findUnique.mockResolvedValue({ id: 1 });
    db.user.upsert.mockResolvedValue({
      id: 7,
      githubId: null,
      name: 'Google User',
      email: 'google@example.com',
      avatar: 'https://example.com/avatar.png',
      platformRole: 'USER',
      status: 'ACTIVE',
      createdAt: new Date(),
      plan: {
        id: 1,
        name: 'Free',
        maxProjects: 3,
        buildMinutes: 300,
        bandwidthGb: 10,
        memoryMb: 512,
        cpu: 0.5,
      },
    });

    const result = await AuthService.loginWithGoogle('one-time-code', 'expected-google-nonce');

    expect(result.user.githubId).toBeNull();
    expect(result.user.email).toBe('google@example.com');
    expect(db.user.upsert).toHaveBeenCalledWith({
      where: { googleId: 'google-subject-123' },
      update: {
        name: 'Google User',
        email: 'google@example.com',
        avatar: 'https://example.com/avatar.png',
      },
      create: {
        name: 'Google User',
        email: 'google@example.com',
        avatar: 'https://example.com/avatar.png',
        googleId: 'google-subject-123',
        githubId: null,
        planId: 1,
        platformRole: 'USER',
        status: 'ACTIVE',
      },
      include: { plan: true },
    });
  });

  it('rejects an unverified Google email before creating an account', async () => {
    emailVerified = false;
    stubGoogleFetch();

    await expect(
      AuthService.loginWithGoogle('one-time-code', 'expected-google-nonce'),
    ).rejects.toThrow('Google identity token is invalid or its email is not verified');
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it('rejects an ID token issued for another OAuth request', async () => {
    stubGoogleFetch();

    await expect(AuthService.loginWithGoogle('one-time-code', 'another-nonce')).rejects.toThrow(
      'Google identity token is invalid or its email is not verified',
    );
    expect(db.user.upsert).not.toHaveBeenCalled();
  });
});

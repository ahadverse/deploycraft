import { randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { AppError, badRequest, unauthorized } from '@/core/errors/app-error';
import { jwtUtils } from '@/core/jwt';
import type { AuthUser } from './auth.types';
import type { PlatformRole, UserStatus } from '@/generated/prisma/enums';

const googleJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

const buildGithubAuthUrl = (): { url: string; state: string } => {
  const state = randomBytes(32).toString('hex');
  const params = new URLSearchParams({
    client_id: config.GITHUB_CLIENT_ID,
    redirect_uri: config.GITHUB_CALLBACK_URL,
    scope: 'read:user user:email',
    state,
  });
  return {
    url: `https://github.com/login/oauth/authorize?${params.toString()}`,
    state,
  };
};

const googleOAuthConfig = () => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL } = config;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_CALLBACK_URL) {
    throw new AppError(503, 'GOOGLE_AUTH_NOT_CONFIGURED', 'Google login is not configured');
  }
  return {
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    callbackUrl: GOOGLE_CALLBACK_URL,
  };
};

const buildGoogleAuthUrl = (): { url: string; state: string; nonce: string } => {
  const { clientId, callbackUrl } = googleOAuthConfig();
  const state = randomBytes(32).toString('hex');
  const nonce = randomBytes(32).toString('hex');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
  });
  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    state,
    nonce,
  };
};

const fetchGithubUser = async (accessToken: string) => {
  const res = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw badRequest('Failed to fetch GitHub user');

  const data = (await res.json()) as {
    id: number;
    name: string | null;
    email: string | null;
    avatar_url: string | null;
  };

  let email = data.email;
  if (!email) {
    const emailRes = await fetch('https://api.github.com/user/emails', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json' },
    });
    if (emailRes.ok) {
      const emails = (await emailRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      email = emails.find((e) => e.primary && e.verified)?.email ?? null;
    }
  }

  return { id: data.id, name: data.name, email, avatar_url: data.avatar_url };
};

const toAuthUser = (user: {
  id: number;
  githubId: bigint | null;
  googleId: string | null;
  name: string | null;
  email: string | null;
  avatar: string | null;
  platformRole: PlatformRole;
  status: UserStatus;
  createdAt: Date;
  plan: {
    id: number;
    name: string;
    maxProjects: number;
    buildMinutes: number;
    bandwidthGb: number;
    memoryMb: number;
    cpu: { toNumber(): number } | number;
  };
}): AuthUser => ({
  id: user.id,
  githubId: user.githubId?.toString() ?? null,
  googleConnected: Boolean(user.googleId),
  name: user.name,
  email: user.email,
  avatar: user.avatar,
  platformRole: user.platformRole,
  status: user.status,
  plan: {
    id: user.plan.id,
    name: user.plan.name,
    maxProjects: user.plan.maxProjects,
    buildMinutes: user.plan.buildMinutes,
    bandwidthGb: user.plan.bandwidthGb,
    memoryMb: user.plan.memoryMb,
    cpu: typeof user.plan.cpu === 'number' ? user.plan.cpu : user.plan.cpu.toNumber(),
  },
  createdAt: user.createdAt,
});

const loginWithGithub = async (code: string): Promise<{ token: string; user: AuthUser }> => {
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: config.GITHUB_CLIENT_ID,
      client_secret: config.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: config.GITHUB_CALLBACK_URL,
    }),
  });
  const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
  if (!tokenData.access_token) {
    throw badRequest(`GitHub OAuth failed: ${tokenData.error ?? 'unknown'}`);
  }

  const ghUser = await fetchGithubUser(tokenData.access_token);

  const freePlan = await prisma.plan.findUnique({ where: { name: 'Free' } });
  if (!freePlan) throw new Error('Free plan not found — run `pnpm run db:seed` first');

  const user = await prisma.user.upsert({
    where: { githubId: BigInt(ghUser.id) },
    update: { name: ghUser.name, email: ghUser.email, avatar: ghUser.avatar_url },
    create: {
      githubId: BigInt(ghUser.id),
      name: ghUser.name,
      email: ghUser.email,
      avatar: ghUser.avatar_url,
      planId: freePlan.id,
      platformRole: 'USER',
      status: 'ACTIVE',
    },
    include: { plan: true },
  });

  const token = await jwtUtils.sign({ userId: user.id, role: user.platformRole });
  return { token, user: toAuthUser(user) };
};

const loginWithGoogle = async (
  code: string,
  expectedNonce: string,
): Promise<{ token: string; user: AuthUser }> => {
  const { clientId, clientSecret, callbackUrl } = googleOAuthConfig();
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callbackUrl,
      grant_type: 'authorization_code',
    }),
  });
  const tokenData = (await tokenRes.json()) as { id_token?: string };
  if (!tokenRes.ok || !tokenData.id_token) {
    throw badRequest('Google OAuth failed to return an ID token');
  }

  const { payload } = await jwtVerify(tokenData.id_token, googleJwks, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: clientId,
  });
  if (
    typeof payload.sub !== 'string' ||
    typeof payload.email !== 'string' ||
    payload.email_verified !== true ||
    payload.nonce !== expectedNonce
  ) {
    throw badRequest('Google identity token is invalid or its email is not verified');
  }

  const freePlan = await prisma.plan.findUnique({ where: { name: 'Free' } });
  if (!freePlan) throw new Error('Free plan not found — run `pnpm run db:seed` first');

  const profile = {
    name: typeof payload.name === 'string' ? payload.name : null,
    email: payload.email,
    avatar: typeof payload.picture === 'string' ? payload.picture : null,
  };
  const user = await prisma.user.upsert({
    where: { googleId: payload.sub },
    update: profile,
    create: {
      ...profile,
      googleId: payload.sub,
      githubId: null,
      planId: freePlan.id,
      platformRole: 'USER',
      status: 'ACTIVE',
    },
    include: { plan: true },
  });

  const token = await jwtUtils.sign({ userId: user.id, role: user.platformRole });
  return { token, user: toAuthUser(user) };
};

const getMe = async (userId: number): Promise<AuthUser> => {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { plan: true } });
  if (!user) throw unauthorized('User not found');
  return toAuthUser(user);
};

export const AuthService = {
  buildGithubAuthUrl,
  buildGoogleAuthUrl,
  loginWithGithub,
  loginWithGoogle,
  getMe,
};

import { randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { AppError, badRequest, conflict, unauthorized } from '@/core/errors/app-error';
import { jwtUtils } from '@/core/jwt';
import { loadAdmin } from './admin-session';
import type { AuthUser } from './auth.types';
import type { Prisma } from '@/generated/prisma/client';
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

/** The GitHub account behind an OAuth code. */
const githubIdentity = async (code: string) => {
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

  return fetchGithubUser(tokenData.access_token);
};

const loginWithGithub = async (code: string): Promise<{ token: string; user: AuthUser }> => {
  const ghUser = await githubIdentity(code);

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

/** The Google account behind an OAuth code. */
const googleIdentity = async (code: string, expectedNonce: string) => {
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
  return {
    googleId: payload.sub,
    profile: {
      name: typeof payload.name === 'string' ? payload.name : null,
      email: payload.email,
      avatar: typeof payload.picture === 'string' ? payload.picture : null,
    },
  };
};

const loginWithGoogle = async (
  code: string,
  expectedNonce: string,
): Promise<{ token: string; user: AuthUser }> => {
  const { googleId, profile } = await googleIdentity(code, expectedNonce);

  const freePlan = await prisma.plan.findUnique({ where: { name: 'Free' } });
  if (!freePlan) throw new Error('Free plan not found — run `pnpm run db:seed` first');

  const user = await prisma.user.upsert({
    where: { googleId },
    update: profile,
    create: {
      ...profile,
      googleId,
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

const linkOwner = {
  id: true,
  githubId: true,
  googleId: true,
  status: true,
  platformRole: true,
  plan: { select: { name: true } },
  _count: { select: { projects: true } },
} as const;

/**
 * What has to change before a GitHub or Google account can be linked to `userId`. Each belongs to
 * one DeployCraft account. When its owner is an account that holds no projects, made by signing in
 * the other way, the person here is that owner: the sign-in and the usage move over, and the empty
 * account is closed. The row stays, because the audit log refers to it. Any other owner keeps it.
 */
const takeOver = (
  owner: Prisma.UserGetPayload<{ select: typeof linkOwner }> | null,
  userId: number,
  provider: 'GitHub' | 'Google',
) => {
  if (!owner || owner.id === userId) return [];
  const empty =
    owner.status === 'ACTIVE' &&
    owner.platformRole === 'USER' &&
    owner.plan.name === 'Free' &&
    owner._count.projects === 0 &&
    (owner.githubId === null || owner.googleId === null);
  if (!empty) {
    throw conflict(`This ${provider} account is already linked to another DeployCraft account`);
  }
  return [
    prisma.usageDaily.updateMany({ where: { userId: owner.id }, data: { userId } }),
    prisma.user.update({
      where: { id: owner.id },
      data: {
        githubId: null,
        googleId: null,
        status: 'SUSPENDED',
        suspendedReason: `Closed: its ${provider} sign-in was moved to account #${userId}`,
      },
    }),
  ];
};

/**
 * Links a GitHub account to the signed-in user (e.g. one who signed up with Google), so they can
 * import repositories.
 */
const connectGithub = async (userId: number, code: string): Promise<void> => {
  const ghUser = await githubIdentity(code);
  const githubId = BigInt(ghUser.id);

  const [user, owner] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { githubId: true, name: true, email: true, avatar: true },
    }),
    prisma.user.findUnique({ where: { githubId }, select: linkOwner }),
  ]);
  if (!user) throw unauthorized('User not found');
  if (user.githubId !== null && user.githubId !== githubId) {
    throw conflict('Your account is already linked to a different GitHub account');
  }
  const before = takeOver(owner, userId, 'GitHub');

  await prisma.$transaction([
    ...before,
    prisma.user.update({
      where: { id: userId },
      data: {
        githubId,
        // Keep what the user already has; fill only the gaps.
        name: user.name ?? ghUser.name,
        email: user.email ?? ghUser.email,
        avatar: user.avatar ?? ghUser.avatar_url,
      },
    }),
  ]);
};

/** Links a Google account to the signed-in user, as a second way to sign in. */
const connectGoogle = async (userId: number, code: string, nonce: string): Promise<void> => {
  const { googleId, profile } = await googleIdentity(code, nonce);
  const [user, owner] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { googleId: true, name: true, email: true, avatar: true },
    }),
    prisma.user.findUnique({ where: { googleId }, select: linkOwner }),
  ]);
  if (!user) throw unauthorized('User not found');
  if (user.googleId !== null && user.googleId !== googleId) {
    throw conflict('Your account is already linked to a different Google account');
  }
  const before = takeOver(owner, userId, 'Google');

  await prisma.$transaction([
    ...before,
    prisma.user.update({
      where: { id: userId },
      data: {
        googleId,
        name: user.name ?? profile.name,
        email: user.email ?? profile.email,
        avatar: user.avatar ?? profile.avatar,
      },
    }),
  ]);
};

const getMe = async (userId: number, impersonatorId?: number): Promise<AuthUser> => {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { plan: true } });
  if (!user) throw unauthorized('User not found');
  if (impersonatorId === undefined) return toAuthUser(user);
  const admin = await prisma.user.findUnique({
    where: { id: impersonatorId },
    select: { id: true, name: true },
  });
  return { ...toAuthUser(user), impersonatedBy: admin ?? { id: impersonatorId, name: null } };
};

/** How long an admin may view the app as a user before the session ends. */
export const IMPERSONATION_SESSION = '1h';
export const IMPERSONATION_SESSION_MS = 60 * 60 * 1000;

// Tickets already traded for a session, until they would have expired anyway.
const usedTickets = new Map<string, number>();

/**
 * Trades an admin's one-minute ticket for a read-only session as that user. The admin must
 * still be an admin with the users area, and the account must be a customer's.
 */
const startImpersonation = async (ticket: string) => {
  let claims: Awaited<ReturnType<typeof jwtUtils.verifyImpersonationTicket>>;
  try {
    claims = await jwtUtils.verifyImpersonationTicket(ticket);
  } catch {
    throw unauthorized('This link has expired. Start again from the admin panel.');
  }
  const now = Date.now();
  for (const [jti, expiresAt] of usedTickets) if (expiresAt < now) usedTickets.delete(jti);
  if (usedTickets.has(claims.jti)) throw unauthorized('This link was already used.');
  usedTickets.set(claims.jti, claims.expiresAt);

  const admin = await loadAdmin(claims.adminId);
  if (!admin?.areas.includes('users')) throw unauthorized('Admin access is required.');
  const user = await prisma.user.findUnique({
    where: { id: claims.userId },
    select: { id: true, platformRole: true },
  });
  if (user?.platformRole !== 'USER') throw unauthorized('Only customer accounts can be opened.');

  return jwtUtils.sign(
    { userId: user.id, role: user.platformRole, impersonatorId: admin.id },
    IMPERSONATION_SESSION,
  );
};

export const AuthService = {
  buildGithubAuthUrl,
  buildGoogleAuthUrl,
  loginWithGithub,
  connectGithub,
  loginWithGoogle,
  connectGoogle,
  getMe,
  startImpersonation,
};

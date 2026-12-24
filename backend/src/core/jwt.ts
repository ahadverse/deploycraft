import { createHash } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { config } from './config';
import type { PlatformRole } from '@/generated/prisma/enums';

export type JwtPayload = {
  userId: number;
  role: PlatformRole;
};

const jwtSecret = new TextEncoder().encode(config.JWT_SECRET);

const sign = async (payload: JwtPayload): Promise<string> => {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(jwtSecret);
};

const verify = async (token: string): Promise<JwtPayload> => {
  const { payload } = await jwtVerify(token, jwtSecret);
  return {
    userId: payload.userId as number,
    role: payload.role as PlatformRole,
  };
};

// Admin sessions use their own key, audience and lifetime: a user token never opens the admin API,
// and an admin token never works as a user session.
const adminSecret = createHash('sha256').update(`${config.JWT_SECRET}:admin-session`).digest();
const ADMIN_AUDIENCE = 'deploycraft-admin';
export const ADMIN_SESSION_HOURS = 12;

const signAdmin = async (userId: number): Promise<string> =>
  new SignJWT({ userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(ADMIN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_HOURS}h`)
    .sign(adminSecret);

/** The admin's id and when the session began (seconds), from a valid admin token. */
const verifyAdmin = async (token: string): Promise<{ userId: number; issuedAt: number }> => {
  const { payload } = await jwtVerify(token, adminSecret, { audience: ADMIN_AUDIENCE });
  if (typeof payload.userId !== 'number' || typeof payload.iat !== 'number') {
    throw new Error('Invalid admin token');
  }
  return { userId: payload.userId, issuedAt: payload.iat };
};

export const jwtUtils = {
  sign,
  verify,
  signAdmin,
  verifyAdmin,
};

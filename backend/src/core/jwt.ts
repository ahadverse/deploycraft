import { createHash, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { config } from './config';
import type { PlatformRole } from '@/generated/prisma/enums';

export type JwtPayload = {
  userId: number;
  role: PlatformRole;
  /** Set when an admin is viewing the app as this user: that admin's id. */
  impersonatorId?: number;
};

const jwtSecret = new TextEncoder().encode(config.JWT_SECRET);

const sign = async (payload: JwtPayload, expiresIn = '7d'): Promise<string> => {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(jwtSecret);
};

const verify = async (token: string): Promise<JwtPayload> => {
  const { payload } = await jwtVerify(token, jwtSecret);
  return {
    userId: payload.userId as number,
    role: payload.role as PlatformRole,
    ...(typeof payload.impersonatorId === 'number'
      ? { impersonatorId: payload.impersonatorId }
      : {}),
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

// "Log in as user": the admin app gets a one-minute ticket, and the user app trades it for a
// session. Its own key and audience keep it from working as any other token.
const ticketSecret = createHash('sha256')
  .update(`${config.JWT_SECRET}:impersonation-ticket`)
  .digest();
const TICKET_AUDIENCE = 'deploycraft-impersonation';
export const IMPERSONATION_TICKET_SECONDS = 60;

const signImpersonationTicket = async (adminId: number, userId: number): Promise<string> =>
  new SignJWT({ adminId, userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(TICKET_AUDIENCE)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${IMPERSONATION_TICKET_SECONDS}s`)
    .sign(ticketSecret);

const verifyImpersonationTicket = async (token: string) => {
  const { payload } = await jwtVerify(token, ticketSecret, { audience: TICKET_AUDIENCE });
  const { adminId, userId, jti, exp } = payload;
  if (typeof adminId !== 'number' || typeof userId !== 'number' || !jti || !exp) {
    throw new Error('Invalid impersonation ticket');
  }
  return { adminId, userId, jti, expiresAt: exp * 1000 };
};

export const jwtUtils = {
  sign,
  verify,
  signAdmin,
  verifyAdmin,
  signImpersonationTicket,
  verifyImpersonationTicket,
};

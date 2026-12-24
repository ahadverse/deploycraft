import type { adminAreaSchema } from '@deploycraft/shared';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { forbidden, unauthorized } from '@/core/errors/app-error';
import { ADMIN_SESSION_HOURS, jwtUtils } from '@/core/jwt';

export type AdminArea = z.infer<typeof adminAreaSchema>;
export const ADMIN_AREAS: AdminArea[] = ['users', 'projects', 'plans', 'reports', 'system'];

/**
 * The admin session cookie. Separate from the user's `token` cookie, and only sent to the admin API.
 */
export const ADMIN_COOKIE = 'admin_token';
export const adminCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: config.NODE_ENV === 'production',
  path: '/api/v1/admin',
  maxAge: ADMIN_SESSION_HOURS * 60 * 60 * 1000,
};
export const clearAdminCookie = (res: Response) =>
  res.clearCookie(ADMIN_COOKIE, { path: adminCookieOptions.path });

/**
 * The admin behind an account, read from the database (a session can be hours old).
 * Null when it has no admin sign-in, is suspended, or is not an admin any more.
 */
export async function loadAdmin(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      platformRole: true,
      status: true,
      adminPermission: { select: { areas: true } },
      adminCredential: { select: { email: true, passwordChangedAt: true } },
    },
  });
  if (!user?.adminCredential || user.status === 'SUSPENDED') return null;
  const { name, adminCredential } = user;
  const base = {
    id: userId,
    name,
    email: adminCredential.email,
    passwordChangedAt: adminCredential.passwordChangedAt,
  };
  if (user.platformRole === 'SUPER_ADMIN') {
    return { ...base, role: user.platformRole, areas: ADMIN_AREAS };
  }
  if (user.platformRole === 'SUB_ADMIN') {
    const areas = (user.adminPermission?.areas ?? []).filter((a): a is AdminArea =>
      ADMIN_AREAS.includes(a as AdminArea),
    );
    return { ...base, role: user.platformRole, areas };
  }
  return null;
}

/**
 * Admin routes: need an admin session from the admin login, never the user's login.
 * `area`: a sub-admin needs that permission (T43); 'super': super admins only.
 * A removed admin, or one whose password changed, loses access at once.
 */
export const requireAdmin =
  (area?: AdminArea | 'super') => async (req: Request, res: Response, next: NextFunction) => {
    const token = req.cookies?.[ADMIN_COOKIE] as string | undefined;
    if (!token) return next(unauthorized('Admin sign-in required'));
    try {
      let session: { userId: number; issuedAt: number };
      try {
        session = await jwtUtils.verifyAdmin(token);
      } catch {
        clearAdminCookie(res);
        return next(unauthorized('Your admin session has ended. Sign in again.'));
      }
      const admin = await loadAdmin(session.userId);
      const stale = (changedAt: Date) => session.issuedAt < Math.floor(changedAt.getTime() / 1000);
      if (!admin || stale(admin.passwordChangedAt)) {
        clearAdminCookie(res);
        return next(unauthorized('Your admin session has ended. Sign in again.'));
      }
      if (area === 'super' && admin.role !== 'SUPER_ADMIN') {
        return next(forbidden('Super admins only'));
      }
      if (area && area !== 'super' && !admin.areas.includes(area)) {
        return next(forbidden(`You have no permission for ${area}`));
      }
      req.user = { userId: admin.id, role: admin.role };
      next();
    } catch (error) {
      next(error);
    }
  };

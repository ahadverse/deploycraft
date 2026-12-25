import type { NextFunction, Request, Response } from 'express';
import { forbidden, notFound, unauthorized } from '@/core/errors/app-error';
import { jwtUtils } from '@/core/jwt';
import type { PlatformRole } from '@/generated/prisma/enums';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const checkAuth =
  (...allowedRoles: PlatformRole[]) =>
  async (req: Request, _res: Response, next: NextFunction) => {
    const token = req.cookies?.token as string | undefined;
    if (!token) return next(unauthorized());

    try {
      const payload = await jwtUtils.verify(token);
      req.user = payload;

      // An admin viewing the app as a user may look, not change anything (signing out excepted).
      if (payload.impersonatorId !== undefined && !READ_METHODS.has(req.method)) {
        if (!req.originalUrl.split('?')[0]?.endsWith('/auth/logout')) {
          return next(forbidden('Read-only: you are viewing this account as an admin'));
        }
      }

      if (allowedRoles.length > 0 && !allowedRoles.includes(payload.role)) {
        return next(forbidden('You do not have permission to perform this action'));
      }

      next();
    } catch {
      next(unauthorized());
    }
  };

export const assertOwnership = (
  reqUser: { userId: number; role: PlatformRole } | undefined,
  ownerUserId: number,
) => {
  if (!reqUser) throw unauthorized();
  if (reqUser.role === 'SUPER_ADMIN') return;
  if (reqUser.userId !== ownerUserId) {
    throw notFound('Resource not found');
  }
};

import type { NextFunction, Request, Response } from 'express';
import { forbidden, notFound, unauthorized } from '@/core/errors/app-error';
import { jwtUtils } from '@/core/jwt';
import type { PlatformRole } from '@/generated/prisma/enums';

export const checkAuth =
  (...allowedRoles: PlatformRole[]) =>
  async (req: Request, _res: Response, next: NextFunction) => {
    const token = req.cookies?.token as string | undefined;
    if (!token) return next(unauthorized());

    try {
      const payload = await jwtUtils.verify(token);
      req.user = payload;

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

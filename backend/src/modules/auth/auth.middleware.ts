import type { NextFunction, Request, Response } from 'express';
import { unauthorized } from '@/core/errors/app-error';
import { jwtUtils } from '@/core/jwt';


export const checkAuth = () => async (req: Request, _res: Response, next: NextFunction) => {
  const token = req.cookies?.token as string | undefined;

  if (!token) {
    return next(unauthorized());
  }

  try {
    req.user = await jwtUtils.verify(token);
    next();
  } catch {
    next(unauthorized());
  }
};
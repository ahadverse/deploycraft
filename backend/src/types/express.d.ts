import type { JwtPayload } from '@/modules/auth/auth.types';

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
    interface Locals {
      errorCode?: string;
    }
  }
}

export {};
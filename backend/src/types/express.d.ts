import type { JwtPayload } from '@/core/jwt';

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

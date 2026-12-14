import type { ApiError } from '@deploycraft/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@/generated/prisma/client';
import { AppError } from './app-error';

const prismaErrors: Record<string, [status: number, code: string, message: string]> = {
  P2002: [409, 'CONFLICT', 'Resource already exists'],
  P2003: [409, 'CONFLICT', 'A related resource is missing or still in use'],
  P2025: [404, 'NOT_FOUND', 'Resource not found'],
};

function isClientError(err: unknown): err is Error & { status: number; type?: string } {
  if (!(err instanceof Error) || !('status' in err)) return false;
  return typeof err.status === 'number' && err.status >= 400 && err.status < 500;
}

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details);
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const known = prismaErrors[err.code];
    if (known) return new AppError(...known);
  }

  if (isClientError(err)) {
    const code = err.type === 'entity.parse.failed' ? 'INVALID_JSON' : 'BAD_REQUEST';
    return new AppError(err.status, code, err.message);
  }

  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong');
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${req.path}`));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const { status, code, message, details } = toAppError(err);
  res.locals.errorCode = code;

  if (status >= 500 || res.headersSent) {
    res.err = err instanceof Error ? err : new Error(String(err));
  }

  if (res.headersSent) {
    res.end();
    return;
  }

  const body: ApiError = { success: false, error: { code, message, details } };
  res.status(status).json(body);
};

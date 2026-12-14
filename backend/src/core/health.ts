import type { HealthStatus } from '@deploycraft/shared';
import { Router } from 'express';
import { pingDatabase } from './db';
import { AppError } from './errors/app-error';
import { sendSuccess } from './http/api-response';

export const healthRouter = Router();

healthRouter.get('/health', async (_req, res) => {
  try {
    await pingDatabase();
  } catch (cause) {
    throw new AppError(503, 'DATABASE_UNAVAILABLE', 'Database is not reachable', undefined, {
      cause,
    });
  }
  const health: HealthStatus = { status: 'ok', database: 'up' };
  sendSuccess(res, health);
});

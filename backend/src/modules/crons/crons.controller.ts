import type { Request, Response } from 'express';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { sendCreated, sendNoContent, sendPaginated, sendSuccess } from '@/core/http/api-response';
import { CronsService } from './crons.service';

const parseId = (raw: string | string[] | undefined, label: string) => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest(`Invalid ${label} id`);
  return id;
};

const parsePagination = (req: Request) => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 20 : Number(req.query.limit);
  if (!Number.isInteger(page) || page < 1) throw badRequest('page must be a positive integer');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw badRequest('limit must be between 1 and 100');
  }
  return { page, limit };
};

const listCrons = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const environmentId = parseId(req.params.id, 'environment');
  const crons = await CronsService.listCrons(environmentId, user);
  sendSuccess(res, crons);
});

const createCron = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const environmentId = parseId(req.params.id, 'environment');
  const body = req.body as { schedule: string; target: string };
  const cron = await CronsService.createCron(environmentId, user, body);
  sendCreated(res, cron);
});

const updateCron = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const cronId = parseId(req.params.id, 'cron');
  const body = req.body as { schedule?: string; enabled?: boolean };
  const cron = await CronsService.updateCron(cronId, user, body);
  sendSuccess(res, cron);
});

const deleteCron = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const cronId = parseId(req.params.id, 'cron');
  await CronsService.deleteCron(cronId, user);
  sendNoContent(res);
});

const listCronRuns = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const cronId = parseId(req.params.id, 'cron');
  const { page, limit } = parsePagination(req);
  const { items, total } = await CronsService.listCronRuns(cronId, user, { page, limit });
  sendPaginated(res, items, { page, limit }, total);
});

export const CronsController = {
  listCrons,
  createCron,
  updateCron,
  deleteCron,
  listCronRuns,
};

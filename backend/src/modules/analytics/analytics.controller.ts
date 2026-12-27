import type { Request, Response } from 'express';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { sendSuccess } from '@/core/http/api-response';
import { AnalyticsService } from './analytics.service';

const parseId = (raw: string | string[] | undefined): number => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw badRequest('Invalid project id');
  }
  return id;
};

const queryString = (value: unknown): string => (typeof value === 'string' ? value : '');

const parseRange = (req: Request) => {
  const from = new Date(queryString(req.query.from));
  const to = new Date(queryString(req.query.to));
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to) {
    throw badRequest('from and to must be valid dates with from before to');
  }
  return { from, to };
};

const parseEnvironmentIds = (req: Request): number[] => {
  const raw = req.query.environmentIds;
  const values = Array.isArray(raw) ? raw : [raw];
  const ids = values
    .flatMap((value) => queryString(value).split(','))
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0);
  return [...new Set(ids)];
};

const getDora = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const projectId = parseId(req.params.id);
  const { from, to } = parseRange(req);
  const environmentIds = parseEnvironmentIds(req);
  const dora = await AnalyticsService.getDora(projectId, user, from, to, environmentIds);
  sendSuccess(res, dora);
});

const getUsage = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const projectId = parseId(req.params.id);
  const { from, to } = parseRange(req);
  const usage = await AnalyticsService.getUsage(projectId, user, from, to);
  sendSuccess(res, usage);
});

const getAccountUsage = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  sendSuccess(res, await AnalyticsService.getAccountUsage(req.user));
});

export const AnalyticsController = { getDora, getUsage, getAccountUsage };

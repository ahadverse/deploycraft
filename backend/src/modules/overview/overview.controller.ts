import type { Request, Response } from 'express';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { sendSuccess } from '@/core/http/api-response';
import { catchAsync } from '@/core/http/catch-async';
import { OverviewService } from './overview.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** `since` is the start of "today" in the user's own time zone; without it, the last 24 hours. */
const parseSince = (raw: unknown) => {
  if (raw === undefined) return new Date(Date.now() - DAY_MS);
  if (typeof raw !== 'string') throw badRequest('since must be an ISO date');
  const since = new Date(raw);
  if (Number.isNaN(since.getTime())) throw badRequest('since must be an ISO date');
  if (Math.abs(Date.now() - since.getTime()) > 2 * DAY_MS) {
    throw badRequest('since must be within the last two days');
  }
  return since;
};

const getOverview = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  sendSuccess(res, await OverviewService.getOverview(req.user, parseSince(req.query.since)));
});

export const OverviewController = { getOverview };

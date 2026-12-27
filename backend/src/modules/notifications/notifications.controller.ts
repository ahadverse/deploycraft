import type { Request, Response } from 'express';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { sendCreated, sendNoContent, sendSuccess } from '@/core/http/api-response';
import { catchAsync } from '@/core/http/catch-async';
import type { ChannelType } from '@/generated/prisma/enums';
import { NotificationService } from './notifications.service';
import type { NotificationEvent } from './notifications.types';

const parseId = (raw: string | string[] | undefined) => {
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid notification channel id');
  return id;
};

const requireUser = (req: Request) => {
  if (!req.user) throw unauthorized();
  return req.user;
};

const list = catchAsync(async (req: Request, res: Response) => {
  sendSuccess(res, await NotificationService.list(requireUser(req)));
});

const create = catchAsync(async (req: Request, res: Response) => {
  const body = req.body as { channel: ChannelType; target: string; events: NotificationEvent[] };
  sendCreated(res, await NotificationService.create(requireUser(req), body));
});

const update = catchAsync(async (req: Request, res: Response) => {
  const body = req.body as { target?: string; events?: NotificationEvent[] };
  sendSuccess(
    res,
    await NotificationService.update(parseId(req.params.id), requireUser(req), body),
  );
});

const remove = catchAsync(async (req: Request, res: Response) => {
  await NotificationService.remove(parseId(req.params.id), requireUser(req));
  sendNoContent(res);
});

const test = catchAsync(async (req: Request, res: Response) => {
  await NotificationService.test(parseId(req.params.id), requireUser(req));
  sendSuccess(res, { delivered: true }, 'Test message sent');
});

export const NotificationController = { list, create, update, remove, test };

import { createDomainSchema, idSchema, updateDomainSchema } from '@deploycraft/shared';
import type { Request, Response } from 'express';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { sendCreated, sendNoContent, sendSuccess } from '@/core/http/api-response';
import { catchAsync } from '@/core/http/catch-async';
import { DomainService } from './domains.service';

function context(req: Request) {
  if (!req.user) throw unauthorized();
  const id = idSchema.max(2_147_483_647).safeParse(Number(req.params.id));
  if (!id.success) throw badRequest('Invalid id');
  return { user: req.user, id: id.data };
}

const list = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = context(req);
  sendSuccess(res, await DomainService.listDomains(id, user));
});

const add = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = context(req);
  sendCreated(res, await DomainService.addDomain(id, user, createDomainSchema.parse(req.body)));
});

const verify = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = context(req);
  sendSuccess(res, await DomainService.verifyDomain(id, user));
});

const update = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = context(req);
  sendSuccess(res, await DomainService.updateDomain(id, user, updateDomainSchema.parse(req.body)));
});

const remove = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = context(req);
  await DomainService.deleteDomain(id, user);
  sendNoContent(res);
});

/** No login: Caddy asks before it requests a certificate. 200 = yes, 404 = no. */
const caddyAsk = catchAsync(async (req: Request, res: Response) => {
  const domain = typeof req.query.domain === 'string' ? req.query.domain : '';
  const allowed = await DomainService.mayIssueCertificate(domain);
  res.status(allowed ? 200 : 404).end();
});

export const DomainController = { list, add, verify, update, remove, caddyAsk };

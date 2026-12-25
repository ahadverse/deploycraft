import { z } from 'zod';
import type { Request, Response } from 'express';
import {
  createReleaseSchema,
  linkDeploymentSchema,
  releaseListQuerySchema,
  updateReleaseSchema,
} from '@deploycraft/shared';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import {
  sendCreated,
  sendNoContent,
  sendPaginated,
  sendSuccess,
} from '@/core/http/api-response';
import { ReleaseService } from './releases.service';

export const releaseEditSchema = updateReleaseSchema.extend({
  changelog: z.string().max(10000).nullable().optional(),
});

const parseId = (raw: string | string[] | undefined): number => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid id');
  return id;
};

const listReleases = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const projectId = parseId(req.params.projectId);

  const parsed = releaseListQuerySchema.safeParse(req.query);
  if (!parsed.success) throw badRequest('Invalid query', parsed.error.issues);

  const { page, limit, from, to } = parsed.data;
  const { items, total } = await ReleaseService.listReleases(
    projectId,
    user,
    { page, limit },
    { from, to },
  );
  sendPaginated(res, items, { page, limit }, total);
});

const getRelease = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const release = await ReleaseService.getReleaseById(id, user);
  sendSuccess(res, release);
});

const createRelease = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const projectId = parseId(req.params.projectId);
  const payload = createReleaseSchema.parse(req.body as unknown);
  const release = await ReleaseService.createRelease(projectId, user, payload);
  sendCreated(res, release);
});

const updateRelease = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const payload = releaseEditSchema.parse(req.body as unknown);
  const release = await ReleaseService.updateRelease(id, user, payload);
  sendSuccess(res, release);
});

const deleteRelease = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  await ReleaseService.deleteRelease(id, user);
  sendNoContent(res);
});

const publishRelease = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const release = await ReleaseService.publishRelease(id, user);
  sendSuccess(res, release);
});

const linkDeployment = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const releaseId = parseId(req.params.id);
  const payload = linkDeploymentSchema.parse(req.body as unknown);
  const deployment = await ReleaseService.linkDeployment(
    releaseId,
    payload.deploymentId,
    user,
  );
  sendSuccess(res, deployment);
});

const unlinkDeployment = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const releaseId = parseId(req.params.id);
  const deploymentId = parseId(req.params.deploymentId);
  await ReleaseService.unlinkDeployment(releaseId, deploymentId, user);
  sendNoContent(res);
});

const newItemSchema = z.object({ title: z.string().trim().min(1).max(255) });
const editItemSchema = newItemSchema.partial().extend({
  checked: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

const listChecklist = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  sendSuccess(res, await ReleaseService.listChecklist(parseId(req.params.id), req.user));
});

const addChecklistItem = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  const { title } = newItemSchema.parse(req.body);
  sendCreated(res, await ReleaseService.addChecklistItem(parseId(req.params.id), title, req.user));
});

const updateChecklistItem = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  const data = editItemSchema.parse(req.body);
  sendSuccess(res, await ReleaseService.updateChecklistItem(parseId(req.params.id), data, req.user));
});

const deleteChecklistItem = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  await ReleaseService.deleteChecklistItem(parseId(req.params.id), req.user);
  sendNoContent(res);
});

const getTrace = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  sendSuccess(res, await ReleaseService.getTrace(parseId(req.params.id), req.user));
});

export const ReleaseController = {
  listReleases,
  getRelease,
  createRelease,
  updateRelease,
  deleteRelease,
  publishRelease,
  linkDeployment,
  unlinkDeployment,
  listChecklist,
  addChecklistItem,
  updateChecklistItem,
  deleteChecklistItem,
  getTrace,
};
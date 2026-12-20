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
  const payload = updateReleaseSchema.parse(req.body as unknown);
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

export const ReleaseController = {
  listReleases,
  getRelease,
  createRelease,
  updateRelease,
  deleteRelease,
  publishRelease,
  linkDeployment,
  unlinkDeployment,
};
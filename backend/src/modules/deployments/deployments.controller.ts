import {
  type createDeploymentSchema,
  deploymentListQuerySchema,
  idSchema,
} from '@deploycraft/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { sendCreated, sendPaginated, sendSuccess } from '@/core/http/api-response';
import { catchAsync } from '@/core/http/catch-async';
import { DeploymentService } from './deployments.service';

function requestContext(req: Request) {
  if (!req.user) throw unauthorized();
  // Ids are INT columns: a bigger number would reach the database and fail there.
  const id = idSchema.max(2_147_483_647).safeParse(Number(req.params.id));
  if (!id.success) throw badRequest('Invalid id');
  return { user: req.user, id: id.data };
}

const list = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  const query = deploymentListQuerySchema.safeParse(req.query);
  if (!query.success) throw badRequest('Invalid query', query.error.issues);

  const { items, total } = await DeploymentService.listDeployments(id, user, query.data);
  sendPaginated(res, items, query.data, total);
});

const get = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  sendSuccess(res, await DeploymentService.getDeployment(id, user));
});

const create = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  // validateRequest has parsed it.
  const body = req.body as z.infer<typeof createDeploymentSchema>;
  sendCreated(res, await DeploymentService.createManualDeployment(id, user, body));
});

export const DeploymentController = { list, get, create };

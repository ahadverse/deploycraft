import {
  type createDeploymentSchema,
  type rollbackSchema,
  deploymentListQuerySchema,
  idSchema,
  runtimeLogQuerySchema,
} from '@deploycraft/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { sendCreated, sendPaginated, sendSuccess } from '@/core/http/api-response';
import { catchAsync } from '@/core/http/catch-async';
import { readRuntimeLogs } from './deployments.runtime-logs';
import { DeploymentService } from './deployments.service';
import { streamDeploymentLog } from './deployments.stream';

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

// T32
const cancel = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  sendSuccess(res, await DeploymentService.cancelDeployment(id, user), 'Deployment cancelled');
});

const retry = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  sendCreated(res, await DeploymentService.retryDeployment(id, user));
});

const redeploy = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  sendCreated(res, await DeploymentService.redeployDeployment(id, user));
});

const rollback = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  // validateRequest has parsed it.
  const { reason } = req.body as z.infer<typeof rollbackSchema>;
  sendCreated(res, await DeploymentService.rollbackDeployment(id, user, reason));
});

/** T60: what the running app printed, newest first. Owner only. */
const runtimeLogs = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  const query = runtimeLogQuerySchema.safeParse(req.query);
  if (!query.success) throw badRequest('Invalid query', query.error.issues);
  await DeploymentService.getDeployment(id, user);
  sendSuccess(res, await readRuntimeLogs(id, query.data));
});

/** T30: stored build log lines, then live ones, as Server-Sent Events. */
const streamLogs = catchAsync(async (req: Request, res: Response) => {
  const { user, id } = requestContext(req);
  // Permission errors must go out as JSON, before the stream opens.
  await DeploymentService.getDeployment(id, user);
  const seq = (raw: unknown) => {
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 ? value : 0;
  };
  const after = Math.max(seq(req.query.after), seq(req.get('last-event-id')));
  await streamDeploymentLog(id, after, req, res);
});

export const DeploymentController = {
  list,
  get,
  create,
  streamLogs,
  runtimeLogs,
  cancel,
  retry,
  redeploy,
  rollback,
};

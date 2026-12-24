import type { Request, Response } from 'express';
import {
  createIncidentSchema,
  incidentListQuerySchema,
  incidentCommentSchema,
  savePostmortemSchema,
  updateIncidentSchema,
} from '@deploycraft/shared';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import {
  sendCreated,
  sendNoContent,
  sendPaginated,
  sendSuccess,
} from '@/core/http/api-response';
import { z } from 'zod';
import { IncidentService } from './incidents.service';

const parseId = (raw: string | string[] | undefined): number => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid id');
  return id;
};

export const newIncidentSchema = createIncidentSchema.extend({
  releaseId: z.number().int().positive().optional(),
});

const listIncidents = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const projectId = parseId(req.params.projectId);

  const parsed = incidentListQuerySchema.safeParse(req.query);
  if (!parsed.success) throw badRequest('Invalid query', parsed.error.issues);

  const { page, limit, status, severity, environment } = parsed.data;
  const { items, total } = await IncidentService.listIncidents(
    projectId,
    user,
    { page, limit },
    { status, severity, environmentId: environment },
  );
  sendPaginated(res, items, { page, limit }, total);
});

const getIncident = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const incident = await IncidentService.getIncidentById(id, user);
  sendSuccess(res, incident);
});

const createIncident = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const projectId = parseId(req.params.projectId);
  const payload = createIncidentSchema.parse(req.body as unknown);
  const incident = await IncidentService.createIncident(projectId, user, payload);
  sendCreated(res, incident);
});

const updateIncident = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const payload = updateIncidentSchema.parse(req.body as unknown);
  const incident = await IncidentService.updateIncident(id, user, payload);
  sendSuccess(res, incident);
});

const deleteIncident = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  await IncidentService.deleteIncident(id, user);
  sendNoContent(res);
});

const listEvents = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  sendSuccess(res, await IncidentService.listEvents(parseId(req.params.id), req.user));
});

const addComment = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  const { message } = incidentCommentSchema.parse(req.body);
  sendCreated(res, await IncidentService.addComment(parseId(req.params.id), message, req.user));
});

const getPostmortem = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  sendSuccess(res, await IncidentService.getPostmortem(parseId(req.params.id), req.user));
});

const savePostmortem = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw unauthorized();
  const data = savePostmortemSchema.parse(req.body);
  sendSuccess(res, await IncidentService.savePostmortem(parseId(req.params.id), data, req.user));
});

export const IncidentController = {
  listIncidents,
  getIncident,
  createIncident,
  updateIncident,
  deleteIncident,
  listEvents,
  addComment,
  getPostmortem,
  savePostmortem,
};

import {
  type createProjectSchema,
  idSchema,
  paginationQuerySchema,
  type updateEnvironmentSchema,
  type updateProjectSchema,
} from '@deploycraft/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { sendCreated, sendNoContent, sendPaginated, sendSuccess } from '@/core/http/api-response';
import { ProjectService } from './projects.service';

const parseId = (raw: string | string[] | undefined): number => {
  // Ids are INT columns: a bigger number would reach the database and fail there.
  const id = idSchema.max(2_147_483_647).safeParse(Number(raw));
  if (!id.success) throw badRequest('Invalid id');
  return id.data;
};

const listProjects = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const parsed = paginationQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw badRequest('Invalid query', parsed.error.issues);
  }

  const { items, total } = await ProjectService.listProjects(user.userId, parsed.data);
  sendPaginated(res, items, parsed.data, total);
});

const getProject = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const project = await ProjectService.getProjectById(id, user);
  sendSuccess(res, project);
});

const createProject = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  // validateRequest has parsed it.
  const body = req.body as z.infer<typeof createProjectSchema>;
  const project = await ProjectService.createProject(user, body);
  sendCreated(res, project);
});

const updateProject = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const body = req.body as z.infer<typeof updateProjectSchema>;
  const project = await ProjectService.updateProject(id, user, body);
  sendSuccess(res, project);
});

const deleteProject = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  await ProjectService.deleteProject(id, user);
  sendNoContent(res);
});

const listProjectEnvironments = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const envs = await ProjectService.listEnvironments(id, user);
  sendSuccess(res, envs);
});

const getEnvironment = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const env = await ProjectService.getEnvironmentById(id, user);
  sendSuccess(res, env);
});

const updateEnvironment = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const body = req.body as z.infer<typeof updateEnvironmentSchema>;
  sendSuccess(res, await ProjectService.updateEnvironment(id, user, body));
});

const listGithubRepos = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const repos = await ProjectService.listGithubRepos(user);
  sendSuccess(res, repos);
});

export const ProjectController = {
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  listProjectEnvironments,
  getEnvironment,
  updateEnvironment,
  listGithubRepos,
};

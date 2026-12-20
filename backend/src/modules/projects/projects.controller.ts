import type { Request, Response } from 'express';
import {
  createProjectSchema,
  paginationQuerySchema,
  updateProjectSchema,
} from '@deploycraft/shared';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import {
  sendCreated,
  sendNoContent,
  sendPaginated,
  sendSuccess,
} from '@/core/http/api-response';
import { ProjectService } from './projects.service';

const parseId = (raw: string | string[] | undefined): number => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw badRequest('Invalid project id');
  }
  return id;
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

  const payload = createProjectSchema.parse(req.body as unknown);
  const project = await ProjectService.createProject(user, payload);
  sendCreated(res, project);
});

const updateProject = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const payload = updateProjectSchema.parse(req.body as unknown);
  const project = await ProjectService.updateProject(id, user, payload);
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
  listGithubRepos,
};
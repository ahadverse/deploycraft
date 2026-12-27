import type { Request, Response } from 'express';
import {
  createProjectSchema,
  githubBranchesQuerySchema,
  githubBuildQuerySchema,
  createEnvironmentSchema,
  paginationQuerySchema,
  saveEnvSchema,
  updateEnvironmentSchema,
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
  // Ids are INT columns: a bigger number would reach the database and fail there.
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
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

const getProjectPreview = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const image = await ProjectService.getProjectPreview(parseId(req.params.id), user);
  // The address carries the time it was taken, so a new picture has a new address.
  res.type('image/webp').set('Cache-Control', 'private, max-age=31536000, immutable').send(image);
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

const createEnvironment = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const projectId = parseId(req.params.id);
  const payload = createEnvironmentSchema.parse(req.body as unknown);
  const env = await ProjectService.createEnvironment(projectId, user, payload);
  sendCreated(res, env);
});

const updateEnvironment = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const payload = updateEnvironmentSchema.parse(req.body as unknown);
  const env = await ProjectService.updateEnvironment(id, user, payload);
  sendSuccess(res, env);
});

const deleteEnvironment = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  await ProjectService.deleteEnvironment(id, user);
  sendNoContent(res);
});

const listEnvironmentVariables = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const variables = await ProjectService.listEnvironmentVariables(id, user);
  sendSuccess(res, variables);
});

const saveEnvironmentVariables = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const id = parseId(req.params.id);
  const payload = saveEnvSchema.parse(req.body as unknown);
  const variables = await ProjectService.saveEnvironmentVariables(id, user, payload.variables);
  sendSuccess(res, variables);
});

const githubInstallUrl = catchAsync(async (_req: Request, res: Response) => {
  sendSuccess(res, { url: await ProjectService.githubInstallUrl() });
});

const listGithubRepos = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const repos = await ProjectService.listGithubRepos(user);
  sendSuccess(res, repos);
});

const listGithubBranches = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const { repo } = githubBranchesQuerySchema.parse(req.query);
  sendSuccess(res, await ProjectService.listRepoBranches(user, repo));
});

const detectGithubBuild = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const query = githubBuildQuerySchema.parse(req.query);
  sendSuccess(res, await ProjectService.detectRepoBuild(user, query));
});

const compareEnvironments = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();

  const projectId = parseId(req.params.id);
  const a = parseId(req.query.a as string | string[] | undefined);
  const b = parseId(req.query.b as string | string[] | undefined);

  const result = await ProjectService.compareEnvironments(projectId, a, b, user);
  sendSuccess(res, result);
});
export const ProjectController = {
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  getProjectPreview,
  listProjectEnvironments,
  getEnvironment,
  createEnvironment,
  updateEnvironment,
  deleteEnvironment,
  listEnvironmentVariables,
  saveEnvironmentVariables,
  listGithubRepos,
  listGithubBranches,
  detectGithubBuild,
  githubInstallUrl,
    compareEnvironments,
};

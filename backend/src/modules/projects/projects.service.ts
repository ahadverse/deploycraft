import type {
  createProjectSchema,
  PaginationQuery,
  updateEnvironmentSchema,
  updateProjectSchema,
} from '@deploycraft/shared';
import type { z } from 'zod';
import { prisma } from '@/core/db';
import { badRequest, forbidden, notFound, unauthorized } from '@/core/errors/app-error';
import { getRepository, getUserInstallationId, listInstallationRepos } from '@/core/github/app';
import { encryptSecret } from '@/core/secrets';
import { assertOwnership, type IRequestUser } from '@/modules/auth';

const projectSelect = {
  id: true,
  userId: true,
  name: true,
  slug: true,
  repoFullName: true,
  repoPrivate: true,
  defaultBranch: true,
  framework: true,
  installCommand: true,
  buildCommand: true,
  outputDirectory: true,
  rootDirectory: true,
  nodeVersion: true,
  status: true,
  statusPageEnabled: true,
  createdAt: true,
  updatedAt: true,
} as const;

const environmentSelect = {
  id: true,
  projectId: true,
  name: true,
  branch: true,
  status: true,
  currentDeploymentId: true,
  createdAt: true,
  updatedAt: true,
  currentDeployment: {
    select: {
      id: true,
      commitSha: true,
      commitMessage: true,
      branch: true,
      status: true,
      url: true,
      finishedAt: true,
    },
  },
} as const;

/** A project together with its environments. */
const projectDetailSelect = {
  ...projectSelect,
  environments: { orderBy: { id: 'asc' }, select: environmentSelect },
} as const;

const slugify = (name: string): string =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'project';

const uniqueSlug = async (name: string): Promise<string> => {
  const base = slugify(name);
  let slug = base;
  let suffix = 1;
  while (await prisma.project.findUnique({ where: { slug }, select: { id: true } })) {
    suffix += 1;
    slug = `${base.slice(0, 55)}-${suffix}`;
  }
  return slug;
};

const listProjects = async (userId: number, { page, limit }: PaginationQuery) => {
  const where = { userId };
  const [items, total] = await Promise.all([
    prisma.project.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: projectSelect,
    }),
    prisma.project.count({ where }),
  ]);
  return { items, total };
};

const getProjectById = async (id: number, reqUser: IRequestUser) => {
  const project = await prisma.project.findUnique({
    where: { id },
    select: projectDetailSelect,
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);
  return project;
};

const updateProject = async (
  id: number,
  reqUser: IRequestUser,
  data: z.infer<typeof updateProjectSchema>,
) => {
  const existing = await prisma.project.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });
  if (!existing) throw notFound('Project not found');
  assertOwnership(reqUser, existing.userId);

  return prisma.project.update({ where: { id }, data, select: projectSelect });
};

const deleteProject = async (id: number, reqUser: IRequestUser) => {
  const existing = await prisma.project.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });
  if (!existing) throw notFound('Project not found');
  assertOwnership(reqUser, existing.userId);

  await prisma.project.delete({ where: { id } });
};

/** M2.2. Each environment deploys its own branch; PATCH /environments/:id changes it. */
const defaultEnvironments = (defaultBranch: string) => [
  { name: 'development', branch: 'develop' },
  { name: 'staging', branch: 'staging' },
  { name: 'production', branch: defaultBranch },
];

const createProject = async (
  reqUser: IRequestUser,
  payload: z.infer<typeof createProjectSchema>,
) => {
  const user = await prisma.user.findUnique({
    where: { id: reqUser.userId },
    include: { plan: true, _count: { select: { projects: true } } },
  });
  if (!user) throw unauthorized();
  if (user.status === 'SUSPENDED') throw forbidden('Account is suspended');
  if (user._count.projects >= user.plan.maxProjects) {
    throw forbidden(`Project limit reached (${user.plan.name}: max ${user.plan.maxProjects})`);
  }

  // The App is installed by many accounts, so being able to read a repository is not enough:
  // it has to be this user's own. One message for both, so nobody can probe for private repos.
  const repo = await getRepository(payload.repoFullName);
  if (!repo || BigInt(repo.ownerId) !== user.githubId) {
    throw badRequest(
      `Cannot access GitHub repo "${payload.repoFullName}". Give the GitHub App on your account access to it.`,
    );
  }

  const slug = await uniqueSlug(payload.name);

  // The first variables go to every environment, so the first deploy of any of them has them.
  const envVars = () =>
    payload.envVars.map((v) => ({
      key: v.key,
      valueEncrypted: encryptSecret(v.value ?? ''),
      isSecret: v.isSecret,
    }));

  return prisma.project.create({
    data: {
      userId: user.id,
      name: payload.name,
      slug,
      repoId: BigInt(repo.id),
      repoFullName: payload.repoFullName,
      repoPrivate: repo.private,
      defaultBranch: payload.defaultBranch,
      framework: payload.framework ?? null,
      installCommand: payload.installCommand ?? null,
      buildCommand: payload.buildCommand ?? null,
      outputDirectory: payload.outputDirectory ?? null,
      rootDirectory: payload.rootDirectory ?? null,
      nodeVersion: payload.nodeVersion ?? null,
      environments: {
        create: defaultEnvironments(payload.defaultBranch).map((environment) => ({
          ...environment,
          envVars: { create: envVars() },
        })),
      },
    },
    select: projectDetailSelect,
  });
};

const listEnvironments = async (projectId: number, reqUser: IRequestUser) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, userId: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);

  return prisma.environment.findMany({
    where: { projectId },
    orderBy: { id: 'asc' },
    select: environmentSelect,
  });
};

const getEnvironmentById = async (id: number, reqUser: IRequestUser) => {
  const env = await prisma.environment.findUnique({
    where: { id },
    select: { ...environmentSelect, project: { select: { userId: true } } },
  });
  if (!env) throw notFound('Environment not found');
  const { project, ...environment } = env;
  assertOwnership(reqUser, project.userId);
  return environment;
};

const updateEnvironment = async (
  id: number,
  reqUser: IRequestUser,
  data: z.infer<typeof updateEnvironmentSchema>,
) => {
  await getEnvironmentById(id, reqUser);
  return prisma.environment.update({ where: { id }, data, select: environmentSelect });
};

const listGithubRepos = async (reqUser: IRequestUser) => {
  const user = await prisma.user.findUnique({
    where: { id: reqUser.userId },
    select: { githubId: true },
  });
  if (!user) throw unauthorized();

  const installationId = await getUserInstallationId(Number(user.githubId));
  if (!installationId) {
    throw badRequest('GitHub App is not installed for your account');
  }
  return listInstallationRepos(installationId);
};

export const ProjectService = {
  listProjects,
  getProjectById,
  updateProject,
  deleteProject,
  createProject,
  listEnvironments,
  getEnvironmentById,
  updateEnvironment,
  listGithubRepos,
};

import type { PaginationQuery } from '@deploycraft/shared';
import { prisma } from '@/core/db';
import { badRequest, forbidden, notFound, unauthorized } from '@/core/errors/app-error';
import { getInstallationToken, getRepoInstallationId } from '@/core/github/app';
import { encryptSecret } from '@/core/secrets';
import { assertOwnership, type IRequestUser } from '@/modules/auth';
import { getUserInstallationId, listInstallationRepos } from '@/core/github/app';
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
  const project = await prisma.project.findUnique({ where: { id }, select: projectSelect });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);
  return project;
};

const updateProject = async (
  id: number,
  reqUser: IRequestUser,
  data: {
    name?: string;
    framework?: string | null;
    installCommand?: string | null;
    buildCommand?: string | null;
    outputDirectory?: string | null;
    rootDirectory?: string | null;
    nodeVersion?: string | null;
  },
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

const createProject = async (
  reqUser: IRequestUser,
  payload: {
    name: string;
    repoFullName: string;
    defaultBranch: string;
    framework?: string | null;
    installCommand?: string | null;
    buildCommand?: string | null;
    outputDirectory?: string | null;
    rootDirectory?: string | null;
    nodeVersion?: string | null;
    envVars: Array<{ key: string; value?: string; isSecret: boolean }>;
  },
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

  // Fetch GitHub repo info through GitHub App
  const installationId = await getRepoInstallationId(payload.repoFullName);
  const token = await getInstallationToken(installationId);
  const ghRes = await fetch(`https://api.github.com/repos/${payload.repoFullName}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
    },
  });
  if (!ghRes.ok) {
    throw badRequest(`Cannot access GitHub repo "${payload.repoFullName}"`);
  }
  const repo = (await ghRes.json()) as { id: number; private: boolean };

  const slug = await uniqueSlug(payload.name);

  const envVarsCreate = payload.envVars.map((v) => ({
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
        create: {
          name: 'production',
          branch: payload.defaultBranch,
          ...(envVarsCreate.length > 0 ? { envVars: { create: envVarsCreate } } : {}),
        },
      },
    },
    select: projectSelect,
  });
};
const environmentSelect = {
  id: true,
  projectId: true,
  name: true,
  branch: true,
  status: true,
  currentDeploymentId: true,
  createdAt: true,
  updatedAt: true,
} as const;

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
  assertOwnership(reqUser, env.project.userId);

  return {
    id: env.id,
    projectId: env.projectId,
    name: env.name,
    branch: env.branch,
    status: env.status,
    currentDeploymentId: env.currentDeploymentId,
    createdAt: env.createdAt,
    updatedAt: env.updatedAt,
  };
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
    listGithubRepos
};
import type { PaginationQuery } from '@deploycraft/shared';
import { prisma } from '@/core/db';
import {
  AppError,
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized,
} from '@/core/errors/app-error';
import {
  getAppInstallUrl,
  getRepository,
  getUserInstallationId,
  listInstallationRepos,
} from '@/core/github/app';
import { decryptSecret, encryptSecret } from '@/core/secrets';
import { enqueueBuild } from '@/core/queue';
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
    defaultBranch?: string;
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

  // The App is installed by many accounts, so being able to read a repository is not enough:
  // it has to be this user's own. One message for both, so nobody can probe for private repos.
  const repo = await getRepository(payload.repoFullName);
  if (!repo || user.githubId === null || BigInt(repo.ownerId) !== user.githubId) {
    throw badRequest(
      `Cannot access GitHub repo "${payload.repoFullName}". Give the GitHub App on your account access to it.`,
    );
  }

  const slug = await uniqueSlug(payload.name);

  for (const variable of payload.envVars) {
    if (variable.isSecret && variable.value === undefined) {
      throw badRequest(`Secret environment variable "${variable.key}" requires a value`);
    }
  }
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
      // M2.2: development, staging and production, each deploying its own branch.
      environments: {
        create: [
          { name: 'development', branch: 'develop' },
          { name: 'staging', branch: 'staging' },
          { name: 'production', branch: payload.defaultBranch },
        ].map((environment) => ({ ...environment, envVars: { create: envVars() } })),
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

const loadEnvironmentForUser = async (id: number, reqUser: IRequestUser) => {
  const env = await prisma.environment.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      name: true,
      branch: true,
      status: true,
      currentDeploymentId: true,
      project: { select: { userId: true } },
    },
  });
  if (!env) throw notFound('Environment not found');
  assertOwnership(reqUser, env.project.userId);
  return env;
};

const createEnvironment = async (
  projectId: number,
  reqUser: IRequestUser,
  payload: { name: string; branch: string },
) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, userId: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);

  const taken = await prisma.environment.findUnique({
    where: { projectId_name: { projectId, name: payload.name } },
    select: { id: true },
  });
  if (taken) throw conflict(`This project already has an environment named "${payload.name}"`);

  return prisma.environment.create({
    data: { projectId, name: payload.name, branch: payload.branch },
    select: environmentSelect,
  });
};

const updateEnvironment = async (
  id: number,
  reqUser: IRequestUser,
  payload: { name?: string; branch?: string },
) => {
  await loadEnvironmentForUser(id, reqUser);
  return prisma.environment.update({
    where: { id },
    data: payload,
    select: environmentSelect,
  });
};

const deleteEnvironment = async (id: number, reqUser: IRequestUser) => {
  await loadEnvironmentForUser(id, reqUser);
  // A build in flight would lose its environment halfway through.
  const running = await prisma.deployment.count({
    where: { environmentId: id, status: { in: ['PENDING', 'BUILDING'] } },
  });
  if (running) throw conflict('A deployment is running in this environment. Cancel it or wait, then delete.');
  await prisma.environment.delete({ where: { id } });
};

const listEnvironmentVariables = async (id: number, reqUser: IRequestUser) => {
  await loadEnvironmentForUser(id, reqUser);
  const variables = await prisma.envVar.findMany({
    where: { environmentId: id },
    orderBy: { key: 'asc' },
    select: { id: true, key: true, valueEncrypted: true, isSecret: true },
  });
  return variables.map(({ id: variableId, key, valueEncrypted, isSecret }) => ({
    id: variableId,
    key,
    value: isSecret ? null : decryptSecret(valueEncrypted),
    isSecret,
  }));
};

const saveEnvironmentVariables = async (
  id: number,
  reqUser: IRequestUser,
  variables: Array<{ key: string; value?: string; isSecret: boolean }>,
) => {
  const env = await loadEnvironmentForUser(id, reqUser);
  const existing = await prisma.envVar.findMany({
    where: { environmentId: id },
    select: { id: true, key: true, valueEncrypted: true, isSecret: true },
  });
  const existingByKey = new Map(existing.map((variable) => [variable.key, variable]));

  let changed =
    existing.length !== variables.length ||
    existing.some((variable) => !variables.some((next) => next.key === variable.key));
  const creates = variables.map((variable) => {
    const oldVariable = existingByKey.get(variable.key);
    if (variable.value === undefined) {
      if (!oldVariable) {
        if (variable.isSecret) {
          throw badRequest(`Secret environment variable "${variable.key}" requires a value`);
        }
        changed = true;
        return {
          key: variable.key,
          valueEncrypted: encryptSecret(''),
          isSecret: variable.isSecret,
        };
      }
      if (!variable.isSecret && oldVariable.isSecret) {
        changed = true;
      } else if (variable.isSecret !== oldVariable.isSecret) {
        changed = true;
      }
      return {
        key: variable.key,
        valueEncrypted: oldVariable.valueEncrypted,
        isSecret: variable.isSecret,
      };
    }

    if (oldVariable) {
      const oldValue = decryptSecret(oldVariable.valueEncrypted);
      if (oldValue !== variable.value || variable.isSecret !== oldVariable.isSecret) changed = true;
    } else {
      changed = true;
    }
    return {
      key: variable.key,
      valueEncrypted: encryptSecret(variable.value),
      isSecret: variable.isSecret,
    };
  });

  await prisma.$transaction([
    prisma.envVar.deleteMany({ where: { environmentId: id } }),
    prisma.envVar.createMany({ data: creates.map((variable) => ({ environmentId: id, ...variable })) }),
  ]);

  if (changed && env.currentDeploymentId) {
    const current = await prisma.deployment.findUnique({
      where: { id: env.currentDeploymentId },
      select: {
        commitSha: true,
        commitMessage: true,
        commitAuthor: true,
        commitAt: true,
        prNumber: true,
      },
    });
    if (current) {
      const deployment = await prisma.deployment.create({
        data: {
          projectId: env.projectId,
          environmentId: id,
          commitSha: current.commitSha,
          commitMessage: current.commitMessage,
          commitAuthor: current.commitAuthor,
          commitAt: current.commitAt,
          branch: env.branch,
          prNumber: current.prNumber,
          triggeredById: reqUser.userId,
          trigger: 'ENV_CHANGE',
          status: 'PENDING',
        },
        select: { id: true },
      });
      await enqueueBuild(deployment.id);
    }
  }

  return listEnvironmentVariables(id, reqUser);
};
const compareEnvironments = async (
  projectId: number,
  aId: number,
  bId: number,
  reqUser: IRequestUser,
) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, userId: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);

  const envs = await prisma.environment.findMany({
    where: { projectId, id: { in: [aId, bId] } },
    select: {
      id: true,
      envVars: { select: { key: true, valueEncrypted: true, isSecret: true } },
    },
  });

  const envA = envs.find((e) => e.id === aId);
  const envB = envs.find((e) => e.id === bId);
  if (!envA || !envB) {
    throw badRequest('Both environments must belong to this project');
  }

  const mapA = new Map(envA.envVars.map((v) => [v.key, v]));
  const mapB = new Map(envB.envVars.map((v) => [v.key, v]));

  const onlyInA: Array<{ key: string; isSecret: boolean }> = [];
  const onlyInB: Array<{ key: string; isSecret: boolean }> = [];
  const inBoth: Array<{ key: string; isSecret: boolean; differs: boolean }> = [];

  for (const [key, vA] of mapA) {
    const vB = mapB.get(key);
    if (!vB) {
      onlyInA.push({ key, isSecret: vA.isSecret });
      continue;
    }

    const isSecret = vA.isSecret || vB.isSecret;
    let differs = false;
    if (!isSecret) {
      try {
        differs = decryptSecret(vA.valueEncrypted) !== decryptSecret(vB.valueEncrypted);
      } catch {
        differs = true;
      }
    }
    inBoth.push({ key, isSecret, differs });
  }

  for (const [key, vB] of mapB) {
    if (!mapA.has(key)) onlyInB.push({ key, isSecret: vB.isSecret });
  }

  const sortByKey = <T extends { key: string }>(arr: T[]) =>
    arr.sort((a, b) => a.key.localeCompare(b.key));

  return {
    onlyInA: sortByKey(onlyInA),
    onlyInB: sortByKey(onlyInB),
    inBoth: sortByKey(inBoth),
  };
};
const listGithubRepos = async (reqUser: IRequestUser) => {
  const user = await prisma.user.findUnique({
    where: { id: reqUser.userId },
    select: { githubId: true },
  });
  if (!user) throw unauthorized();
  if (user.githubId === null) {
    throw badRequest('GitHub repository access requires a GitHub identity');
  }

  const installationId = await getUserInstallationId(Number(user.githubId));
  if (!installationId) {
    // The client shows an "Install GitHub App" button for this code.
    throw new AppError(
      409,
      'GITHUB_APP_NOT_INSTALLED',
      'Install the DeployCraft GitHub App on your GitHub account to import its repositories',
    );
  }
  return listInstallationRepos(installationId);
};

const githubInstallUrl = () => getAppInstallUrl();

export const ProjectService = {
  githubInstallUrl,
  listProjects,
  getProjectById,
  updateProject,
  deleteProject,
  createProject,
  listEnvironments,
  getEnvironmentById,
  createEnvironment,
  updateEnvironment,
  deleteEnvironment,
  listEnvironmentVariables,
  saveEnvironmentVariables,
    compareEnvironments,
  listGithubRepos,
};
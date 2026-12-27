import { randomInt } from 'node:crypto';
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
import { detectBuild, type PackageJson } from '@/core/frameworks';
import {
  getAppInstallUrl,
  getRepository,
  getUserInstallationId,
  listBranches,
  listFiles,
  listInstallationRepos,
  readRepoFile,
} from '@/core/github/app';
import { hidesCode, SUSPECT_FILES } from '@/core/malware';
import { decryptSecret, encryptSecret } from '@/core/secrets';
import { siteHost, siteUrl } from '@/core/site';
import { enqueueBuild, stopBuild } from '@/core/queue';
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

/**
 * The slug is the site's subdomain. The digits keep one user's "shop" from taking the address of
 * another's, and any project from landing on an address of the platform itself.
 */
const uniqueSlug = async (name: string): Promise<string> => {
  for (;;) {
    const slug = `${slugify(name)}-${randomInt(1000, 10_000)}`;
    if (!(await prisma.project.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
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
    slug?: string;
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
    select: { id: true, userId: true, defaultBranch: true },
  });
  if (!existing) throw notFound('Project not found');
  assertOwnership(reqUser, existing.userId);

  // The address. The worker moves the live site to it within a minute (caddy-sync/routes.ts).
  if (data.slug) {
    const owner = await prisma.project.findUnique({
      where: { slug: data.slug },
      select: { id: true },
    });
    if (owner && owner.id !== id) {
      throw conflict(`"${data.slug}" is already used by another project. Choose another name.`);
    }
  }

  // Production deploys the project's branch, so it follows when that changes.
  if (data.defaultBranch && data.defaultBranch !== existing.defaultBranch) {
    await prisma.environment.updateMany({
      where: { projectId: id, name: PRODUCTION, branch: existing.defaultBranch },
      data: { branch: data.defaultBranch },
    });
  }
  return prisma.project.update({ where: { id }, data, select: projectSelect });
};

/**
 * Everything stored for the project goes with its row (the database cascades). The worker then
 * takes its sites, addresses and images off the server within a minute (worker/jobs/remove).
 */
const deleteProject = async (id: number, reqUser: IRequestUser) => {
  const existing = await prisma.project.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });
  if (!existing) throw notFound('Project not found');
  assertOwnership(reqUser, existing.userId);

  const running = await prisma.deployment.findMany({
    where: { projectId: id, status: { in: ['PENDING', 'BUILDING'] } },
    select: { id: true },
  });
  await prisma.project.delete({ where: { id } });
  // A build that cannot be told finds its deployment gone, and never goes live.
  await Promise.allSettled(running.map((deployment) => stopBuild(deployment.id)));
};

const PRODUCTION = 'production';

/**
 * The App is installed by many accounts, so being able to read a repository is not enough:
 * it has to be this user's own. One message for both, so nobody can probe for private repos.
 */
const requireOwnRepository = async (repoFullName: string, githubId: bigint | null) => {
  const repo = await getRepository(repoFullName);
  if (!repo || githubId === null || BigInt(repo.ownerId) !== githubId) {
    throw badRequest(
      `Cannot access GitHub repo "${repoFullName}". Give the GitHub App on your account access to it.`,
    );
  }
  return repo;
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

  const repo = await requireOwnRepository(payload.repoFullName, user.githubId);
  const slug = await uniqueSlug(payload.name);

  for (const variable of payload.envVars) {
    if (variable.isSecret && variable.value === undefined) {
      throw badRequest(`Secret environment variable "${variable.key}" requires a value`);
    }
  }
  const envVars = payload.envVars.map((v) => ({
    key: v.key,
    valueEncrypted: encryptSecret(v.value ?? ''),
    isSecret: v.isSecret,
  }));

  const { environments, ...project } = await prisma.project.create({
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
      // One branch, the chosen one. More environments can be added in the project's settings.
      environments: {
        create: [
          { name: PRODUCTION, branch: payload.defaultBranch, envVars: { create: envVars } },
        ],
      },
    },
    select: { ...projectSelect, environments: { select: { id: true } } },
  });

  // The client starts the first deployment on it, and shows why when that is refused.
  return { ...project, environmentId: environments[0]!.id };
};

/** The branches of one of the user's repositories. */
const listRepoBranches = async (reqUser: IRequestUser, repoFullName: string) => {
  await requireOwnRepository(repoFullName, await githubIdOf(reqUser));
  return listBranches(repoFullName);
};

const parsePackageJson = (text: string) => {
  try {
    return JSON.parse(text) as PackageJson;
  } catch {
    throw badRequest('package.json is not valid JSON');
  }
};

/** What the build will do with a branch when the settings are left blank. */
const detectRepoBuild = async (
  reqUser: IRequestUser,
  { repo, branch, root }: { repo: string; branch: string; root: string },
) => {
  await requireOwnRepository(repo, await githubIdOf(reqUser));
  const files = await listFiles(repo, root, branch);
  if (!files) throw notFound(`Branch "${branch}" has no folder "${root || '/'}"`);

  const read = (name: string) => readRepoFile(repo, `${root}/${name}`, branch);
  const suspects = files.filter((name) => SUSPECT_FILES.includes(name));
  const [packageText, ...suspectTexts] = await Promise.all([
    files.includes('package.json') ? read('package.json') : null,
    ...suspects.map(read),
  ]);
  const build = detectBuild({
    packageJson: packageText === null ? null : parsePackageJson(packageText),
    nextConfig: suspectTexts[suspects.findIndex((name) => name.startsWith('next.config.'))],
    pnpmLock: files.includes('pnpm-lock.yaml'),
    yarnLock: files.includes('yarn.lock'),
    npmLock: files.includes('package-lock.json'),
  });
  // Said here already, because the build would refuse it.
  return { ...build, malware: suspects.filter((_, i) => hidesCode(suspectTexts[i] ?? '')) };
};

const githubIdOf = async (reqUser: IRequestUser) => {
  const user = await prisma.user.findUnique({
    where: { id: reqUser.userId },
    select: { githubId: true },
  });
  if (!user) throw unauthorized();
  return user.githubId;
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

/** Each with the address its site gets, before its first deployment too. */
const listEnvironments = async (projectId: number, reqUser: IRequestUser) => {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, userId: true, slug: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);

  const environments = await prisma.environment.findMany({
    where: { projectId },
    orderBy: { id: 'asc' },
    select: environmentSelect,
  });
  return environments.map((environment) => ({
    ...environment,
    url: siteUrl(siteHost(project.slug, environment.name)),
  }));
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
  listRepoBranches,
  detectRepoBuild,
};

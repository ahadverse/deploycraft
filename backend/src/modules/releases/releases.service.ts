import type { PaginationQuery, ReleaseTrace } from '@deploycraft/shared';
import type { ReleaseStatus } from '@/generated/prisma/enums';
import { prisma } from '@/core/db';
import { badRequest, conflict, notFound } from '@/core/errors/app-error';
import { ownDomain, shownUrl } from '@/core/site';
import { assertOwnership, type IRequestUser } from '@/modules/auth';

const releaseSelect = {
  id: true,
  projectId: true,
  version: true,
  title: true,
  tag: true,
  notes: true,
  changelog: true,
  status: true,
  publishedAt: true,
  createdAt: true,
} as const;

async function loadProjectForUser(projectId: number, reqUser: IRequestUser) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, userId: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);
  return project;
}

async function loadReleaseForUser(id: number, reqUser: IRequestUser) {
  const release = await prisma.release.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      project: { select: { userId: true } },
    },
  });
  if (!release) throw notFound('Release not found');
  assertOwnership(reqUser, release.project.userId);
  return { id: release.id, projectId: release.projectId };
}

const listReleases = async (
  projectId: number,
  reqUser: IRequestUser,
  { page, limit }: PaginationQuery,
  filters: { from?: string; to?: string } = {},
) => {
  await loadProjectForUser(projectId, reqUser);

  const where = {
    projectId,
    ...(filters.from || filters.to
      ? {
          createdAt: {
            ...(filters.from ? { gte: new Date(filters.from) } : {}),
            ...(filters.to ? { lte: new Date(filters.to) } : {}),
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.release.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: { ...releaseSelect, _count: { select: { deployments: true } } },
    }),
    prisma.release.count({ where }),
  ]);
  return { items, total };
};

const getReleaseById = async (id: number, reqUser: IRequestUser) => {
  const release = await prisma.release.findUnique({
    where: { id },
    select: {
      ...releaseSelect,
      project: { select: { userId: true } },
      deployments: {
        select: {
          id: true,
          commitSha: true,
          status: true,
          environment: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });
  if (!release) throw notFound('Release not found');
  assertOwnership(reqUser, release.project.userId);

  return {
    id: release.id,
    projectId: release.projectId,
    version: release.version,
    title: release.title,
    tag: release.tag,
    notes: release.notes,
    changelog: release.changelog,
    status: release.status,
    publishedAt: release.publishedAt,
    createdAt: release.createdAt,
    deployments: release.deployments,
  };
};

const createRelease = async (
  projectId: number,
  reqUser: IRequestUser,
  payload: {
    version: string;
    title?: string | null;
    tag?: string | null;
    notes?: string | null;
  },
) => {
  await loadProjectForUser(projectId, reqUser);

  const existing = await prisma.release.findUnique({
    where: { projectId_version: { projectId, version: payload.version } },
    select: { id: true },
  });
  if (existing) {
    throw conflict(`Release version ${payload.version} already exists for this project`);
  }

  return prisma.release.create({
    data: {
      projectId,
      createdById: reqUser.userId,
      version: payload.version,
      title: payload.title ?? null,
      tag: payload.tag ?? null,
      notes: payload.notes ?? null,
    },
    select: releaseSelect,
  });
};

const updateRelease = async (
  id: number,
  reqUser: IRequestUser,
  payload: {
    title?: string | null;
    tag?: string | null;
    notes?: string | null;
    changelog?: string | null;
    status?: ReleaseStatus;
  },
) => {
  await loadReleaseForUser(id, reqUser);
  return prisma.release.update({
    where: { id },
    data: payload,
    select: releaseSelect,
  });
};

const deleteRelease = async (id: number, reqUser: IRequestUser) => {
  await loadReleaseForUser(id, reqUser);
  await prisma.release.delete({ where: { id } });
};

const publishRelease = async (id: number, reqUser: IRequestUser) => {
  await loadReleaseForUser(id, reqUser);
  return prisma.release.update({
    where: { id },
    data: {
      status: 'RELEASED',
      publishedAt: new Date(),
    },
    select: releaseSelect,
  });
};

const linkDeployment = async (releaseId: number, deploymentId: number, reqUser: IRequestUser) => {
  const release = await loadReleaseForUser(releaseId, reqUser);

  const deployment = await prisma.deployment.findUnique({
    where: { id: deploymentId },
    select: { id: true, projectId: true, releaseId: true },
  });
  if (!deployment) throw notFound('Deployment not found');
  if (deployment.projectId !== release.projectId) {
    throw badRequest('Deployment does not belong to this project');
  }

  return prisma.deployment.update({
    where: { id: deploymentId },
    data: { releaseId },
    select: { id: true, projectId: true, environmentId: true, releaseId: true },
  });
};

const unlinkDeployment = async (releaseId: number, deploymentId: number, reqUser: IRequestUser) => {
  await loadReleaseForUser(releaseId, reqUser);

  const deployment = await prisma.deployment.findUnique({
    where: { id: deploymentId },
    select: { id: true, releaseId: true },
  });
  if (!deployment) throw notFound('Deployment not found');
  if (deployment.releaseId !== releaseId) {
    throw badRequest('Deployment is not linked to this release');
  }

  await prisma.deployment.update({
    where: { id: deploymentId },
    data: { releaseId: null },
  });
};

const checklistSelect = {
  id: true,
  releaseId: true,
  title: true,
  checked: true,
  position: true,
} as const;

const listChecklist = async (releaseId: number, reqUser: IRequestUser) => {
  await loadReleaseForUser(releaseId, reqUser);
  return prisma.checklistItem.findMany({
    where: { releaseId },
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    select: checklistSelect,
  });
};

const addChecklistItem = async (releaseId: number, title: string, reqUser: IRequestUser) => {
  await loadReleaseForUser(releaseId, reqUser);
  const last = await prisma.checklistItem.findFirst({
    where: { releaseId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });
  return prisma.checklistItem.create({
    data: { releaseId, title, position: (last?.position ?? -1) + 1 },
    select: checklistSelect,
  });
};

async function checkItemOwner(id: number, reqUser: IRequestUser) {
  const item = await prisma.checklistItem.findUnique({
    where: { id },
    select: { releaseId: true },
  });
  if (!item) throw notFound('Checklist item not found');
  await loadReleaseForUser(item.releaseId, reqUser);
}

const updateChecklistItem = async (
  id: number,
  data: { title?: string; checked?: boolean; position?: number },
  reqUser: IRequestUser,
) => {
  await checkItemOwner(id, reqUser);
  return prisma.checklistItem.update({ where: { id }, data, select: checklistSelect });
};

const deleteChecklistItem = async (id: number, reqUser: IRequestUser) => {
  await checkItemOwner(id, reqUser);
  await prisma.checklistItem.delete({ where: { id } });
};

// T61: release → its deployments → the incidents each deployment caused.
const getTrace = async (id: number, reqUser: IRequestUser): Promise<ReleaseTrace> => {
  const release = await prisma.release.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      version: true,
      title: true,
      status: true,
      publishedAt: true,
      createdAt: true,
      project: { select: { userId: true, name: true } },
      deployments: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          commitSha: true,
          commitMessage: true,
          branch: true,
          trigger: true,
          status: true,
          url: true,
          createdAt: true,
          finishedAt: true,
          environment: { select: { name: true, domains: ownDomain } },
          incidents: {
            orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
            select: {
              id: true,
              title: true,
              severity: true,
              status: true,
              startedAt: true,
              resolvedAt: true,
            },
          },
        },
      },
    },
  });
  if (!release) throw notFound('Release not found');
  assertOwnership(reqUser, release.project.userId);

  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return {
    id: release.id,
    projectId: release.projectId,
    projectName: release.project.name,
    version: release.version,
    title: release.title,
    status: release.status,
    publishedAt: iso(release.publishedAt),
    createdAt: release.createdAt.toISOString(),
    deployments: release.deployments.map(({ environment, incidents, ...d }) => ({
      ...d,
      url: shownUrl(environment.domains, d.url),
      environmentName: environment.name,
      createdAt: d.createdAt.toISOString(),
      finishedAt: iso(d.finishedAt),
      incidents: incidents.map((i) => ({
        ...i,
        startedAt: i.startedAt.toISOString(),
        resolvedAt: iso(i.resolvedAt),
      })),
    })),
  };
};

export const ReleaseService = {
  listReleases,
  getReleaseById,
  createRelease,
  updateRelease,
  deleteRelease,
  publishRelease,
  linkDeployment,
  unlinkDeployment,
  listChecklist,
  addChecklistItem,
  updateChecklistItem,
  deleteChecklistItem,
  getTrace,
};

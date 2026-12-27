import type { PaginationQuery } from '@deploycraft/shared';
import type { IncidentSeverity, IncidentStatus } from '@/generated/prisma/enums';
import { IncidentEventType } from '@/generated/prisma/enums';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { badRequest, notFound } from '@/core/errors/app-error';
import { assertOwnership, type IRequestUser } from '@/modules/auth';
import { notifyUser } from '@/modules/notifications';

const incidentSelect = {
  id: true,
  projectId: true,
  environmentId: true,
  deploymentId: true,
  releaseId: true,
  title: true,
  description: true,
  severity: true,
  status: true,
  startedAt: true,
  resolvedAt: true,
  environment: { select: { name: true } },
} as const;

async function loadProjectForUser(projectId: number, reqUser: IRequestUser) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, userId: true, name: true },
  });
  if (!project) throw notFound('Project not found');
  assertOwnership(reqUser, project.userId);
  return project;
}

async function loadIncidentForUser(id: number, reqUser: IRequestUser) {
  const incident = await prisma.incident.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      status: true,
      project: { select: { userId: true } },
    },
  });
  if (!incident) throw notFound('Incident not found');
  assertOwnership(reqUser, incident.project.userId);
  return { id: incident.id, projectId: incident.projectId, status: incident.status };
}

async function resolveLinks(projectId: number, environmentId: number, deploymentId?: number) {
  const env = await prisma.environment.findUnique({
    where: { id: environmentId },
    select: { id: true, projectId: true, currentDeploymentId: true },
  });
  if (!env || env.projectId !== projectId) {
    throw badRequest('Environment does not belong to this project');
  }

  const chosenDeploymentId = deploymentId ?? env.currentDeploymentId;
  if (!chosenDeploymentId) {
    throw badRequest('Environment has no live deployment; provide deploymentId');
  }

  const deployment = await prisma.deployment.findUnique({
    where: { id: chosenDeploymentId },
    select: { id: true, projectId: true, environmentId: true, releaseId: true },
  });
  if (
    !deployment ||
    deployment.projectId !== projectId ||
    deployment.environmentId !== environmentId
  ) {
    throw badRequest('Deployment does not belong to this environment');
  }

  return { deploymentId: deployment.id, releaseId: deployment.releaseId };
}

const listIncidents = async (
  projectId: number,
  reqUser: IRequestUser,
  { page, limit }: PaginationQuery,
  filters: { status?: IncidentStatus; severity?: IncidentSeverity; environmentId?: number } = {},
) => {
  await loadProjectForUser(projectId, reqUser);

  const where = {
    projectId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.severity ? { severity: filters.severity } : {}),
    ...(filters.environmentId ? { environmentId: filters.environmentId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.incident.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: incidentSelect,
    }),
    prisma.incident.count({ where }),
  ]);
  return { items, total };
};

const getIncidentById = async (id: number, reqUser: IRequestUser) => {
  const incident = await prisma.incident.findUnique({
    where: { id },
    select: { ...incidentSelect, project: { select: { userId: true } } },
  });
  if (!incident) throw notFound('Incident not found');
  assertOwnership(reqUser, incident.project.userId);

  const { project, ...rest } = incident;
  void project;
  return rest;
};

const createIncident = async (
  projectId: number,
  reqUser: IRequestUser,
  payload: {
    title: string;
    description?: string | null;
    severity: IncidentSeverity;
    environmentId: number;
    deploymentId?: number;
    releaseId?: number;
  },
) => {
  const project = await loadProjectForUser(projectId, reqUser);

  const links = await resolveLinks(projectId, payload.environmentId, payload.deploymentId);
  if (payload.releaseId) {
    const release = await prisma.release.findUnique({
      where: { id: payload.releaseId },
      select: { projectId: true },
    });
    if (release?.projectId !== projectId) {
      throw badRequest('Release does not belong to this project');
    }
  }

  const incident = await prisma.incident.create({
    data: {
      projectId,
      createdById: reqUser.userId,
      environmentId: payload.environmentId,
      deploymentId: links.deploymentId,
      releaseId: payload.releaseId ?? links.releaseId,
      title: payload.title,
      description: payload.description ?? null,
      severity: payload.severity,
    },
    select: incidentSelect,
  });

  await prisma.incidentEvent.create({
    data: {
      incidentId: incident.id,
      createdById: reqUser.userId,
      type: IncidentEventType.CREATED,
      message: 'Incident created',
    },
  });

  // M8.5: the project owner hears about a new incident.
  void notifyUser(project.userId, 'INCIDENT', {
    title: `${payload.severity} incident: ${payload.title}`,
    text: `Project ${project.name}`,
    url: `${config.FRONTEND_URL}/incidents/${incident.id}`,
  });

  return incident;
};

const updateIncident = async (
  id: number,
  reqUser: IRequestUser,
  payload: { status?: IncidentStatus; severity?: IncidentSeverity },
) => {
  const existing = await loadIncidentForUser(id, reqUser);

  let resolvedAt: Date | null | undefined;
  if (payload.status !== undefined) {
    if (payload.status === 'RESOLVED' && existing.status !== 'RESOLVED') {
      resolvedAt = new Date();
    } else if (payload.status !== 'RESOLVED' && existing.status === 'RESOLVED') {
      resolvedAt = null;
    }
  }

  const data = {
    ...(payload.severity !== undefined ? { severity: payload.severity } : {}),
    ...(payload.status !== undefined ? { status: payload.status } : {}),
    ...(resolvedAt !== undefined ? { resolvedAt } : {}),
  };

  const updated = await prisma.incident.update({
    where: { id },
    data,
    select: incidentSelect,
  });

  if (payload.status !== undefined && payload.status !== existing.status) {
    await prisma.incidentEvent.create({
      data: {
        incidentId: id,
        createdById: reqUser.userId,
        type: IncidentEventType.STATUS_CHANGE,
        message: `Status changed from ${existing.status} to ${payload.status}`,
      },
    });
  }

  return updated;
};

const deleteIncident = async (id: number, reqUser: IRequestUser) => {
  await loadIncidentForUser(id, reqUser);
  await prisma.incident.delete({ where: { id } });
};

// T33: the timeline, oldest first.
const eventSelect = {
  id: true,
  type: true,
  message: true,
  createdAt: true,
  createdBy: { select: { id: true, name: true, avatar: true } },
} as const;

const listEvents = async (id: number, reqUser: IRequestUser) => {
  await loadIncidentForUser(id, reqUser);
  return prisma.incidentEvent.findMany({
    where: { incidentId: id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: eventSelect,
  });
};

const addComment = async (id: number, reqUser: IRequestUser, message: string) => {
  await loadIncidentForUser(id, reqUser);
  return prisma.incidentEvent.create({
    data: {
      incidentId: id,
      createdById: reqUser.userId,
      type: IncidentEventType.COMMENT,
      message,
    },
    select: eventSelect,
  });
};

// T62: one post-mortem per incident.
const postmortemSelect = {
  id: true,
  incidentId: true,
  rootCause: true,
  resolution: true,
  lessons: true,
  actionItems: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, name: true } },
} as const;

type PostmortemFields = {
  rootCause?: string | null;
  resolution?: string | null;
  lessons?: string | null;
  actionItems?: string | null;
};

/** Null until someone writes it. */
const getPostmortem = async (id: number, reqUser: IRequestUser) => {
  await loadIncidentForUser(id, reqUser);
  return prisma.postmortem.findUnique({ where: { incidentId: id }, select: postmortemSelect });
};

const savePostmortem = async (id: number, reqUser: IRequestUser, fields: PostmortemFields) => {
  await loadIncidentForUser(id, reqUser);
  return prisma.postmortem.upsert({
    where: { incidentId: id },
    create: { incidentId: id, createdById: reqUser.userId, ...fields },
    update: fields,
    select: postmortemSelect,
  });
};

export const IncidentService = {
  getPostmortem,
  savePostmortem,
  listEvents,
  addComment,
  listIncidents,
  getIncidentById,
  createIncident,
  updateIncident,
  deleteIncident,
};

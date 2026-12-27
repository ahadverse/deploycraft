import type {
  adminDeploymentListQuerySchema,
  adminProjectListQuerySchema,
  adminUserListQuerySchema,
} from '@deploycraft/shared';
import type { z } from 'zod';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { badRequest, conflict, forbidden, notFound } from '@/core/errors/app-error';
import type { Prisma } from '@/generated/prisma/client';
import { IMPERSONATION_TICKET_SECONDS, jwtUtils } from '@/core/jwt';
import { AuditService } from '@/modules/audit';
import type { IRequestUser } from '@/modules/auth';

type UserListQuery = z.infer<typeof adminUserListQuerySchema>;
type ProjectListQuery = z.infer<typeof adminProjectListQuerySchema>;
type DeploymentListQuery = z.infer<typeof adminDeploymentListQuerySchema>;
type Order = 'asc' | 'desc';
/** Optional columns sort with their empty values last, in either order. */
const nullsLast = (sort: Order) => ({ sort, nulls: 'last' as const });

const userSelect = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  platformRole: true,
  status: true,
  suspendedReason: true,
  createdAt: true,
  plan: { select: { id: true, name: true } },
} as const;

const projectSelect = {
  id: true,
  name: true,
  slug: true,
  repoFullName: true,
  status: true,
  createdAt: true,
  user: { select: { id: true, name: true, email: true } },
} as const;

const contains = (search: string) => ({ contains: search, mode: 'insensitive' as const });

const userOrder = (
  sort: UserListQuery['sort'],
  order: Order,
): Prisma.UserOrderByWithRelationInput => {
  switch (sort) {
    case 'name':
      return { name: nullsLast(order) };
    case 'email':
      return { email: nullsLast(order) };
    case 'role':
      return { platformRole: order };
    case 'status':
      return { status: order };
    case 'plan':
      return { plan: { name: order } };
    default:
      return { createdAt: order };
  }
};

const listUsers = async ({
  page,
  limit,
  search,
  status,
  role,
  plan,
  sort,
  order,
}: UserListQuery) => {
  const term = search?.trim();
  const where: Prisma.UserWhereInput = {
    status,
    platformRole: role,
    planId: plan,
    ...(term ? { OR: [{ name: contains(term) }, { email: contains(term) }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      // The id keeps the order stable when the sort column has equal values.
      orderBy: [userOrder(sort, order), { id: order }],
      skip: (page - 1) * limit,
      take: limit,
      select: userSelect,
    }),
    prisma.user.count({ where }),
  ]);
  return { items, total };
};

const loadTargetUser = async (id: number, admin: IRequestUser) => {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, platformRole: true, status: true },
  });
  if (!user) throw notFound('User not found');
  if (user.id === admin.userId) throw forbidden('You cannot change your own account here');
  if (user.platformRole === 'SUPER_ADMIN') throw forbidden('A super admin cannot be suspended');
  return user;
};

const suspendUser = async (id: number, admin: IRequestUser, reason: string) => {
  const user = await loadTargetUser(id, admin);
  if (user.status === 'SUSPENDED') throw conflict('The user is already suspended');
  return prisma.user.update({
    where: { id },
    data: { status: 'SUSPENDED', suspendedReason: reason },
    select: userSelect,
  });
};

const unsuspendUser = async (id: number, admin: IRequestUser) => {
  const user = await loadTargetUser(id, admin);
  if (user.status === 'ACTIVE') throw conflict('The user is not suspended');
  return prisma.user.update({
    where: { id },
    data: { status: 'ACTIVE', suspendedReason: null },
    select: userSelect,
  });
};

/**
 * "Log in as user": a one-minute link that opens the user app as this customer, read-only.
 * Admin accounts cannot be opened this way. Every start is in the audit log.
 */
const impersonateUser = async (id: number, admin: IRequestUser, ip?: string) => {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, platformRole: true },
  });
  if (!user) throw notFound('User not found');
  if (user.platformRole !== 'USER') throw forbidden('Admin accounts cannot be opened as a user');

  const ticket = await jwtUtils.signImpersonationTicket(admin.userId, user.id);
  await AuditService.createAuditLog({
    actorId: admin.userId,
    ownerId: user.id,
    isAdmin: true,
    action: 'LOGIN',
    resourceType: 'impersonation',
    resourceId: user.id,
    after: { viewedAs: { id: user.id, name: user.name, email: user.email }, readOnly: true },
    ip: ip ?? null,
  });
  const url = new URL('/api/v1/auth/impersonate', config.FRONTEND_URL);
  url.searchParams.set('ticket', ticket);
  return { url: url.toString(), expiresInSeconds: IMPERSONATION_TICKET_SECONDS };
};

const projectOrder = (
  sort: ProjectListQuery['sort'],
  order: Order,
): Prisma.ProjectOrderByWithRelationInput => {
  switch (sort) {
    case 'name':
      return { name: order };
    case 'repo':
      return { repoFullName: order };
    case 'owner':
      return { user: { name: nullsLast(order) } };
    case 'status':
      return { status: order };
    default:
      return { createdAt: order };
  }
};

const listProjects = async ({ page, limit, search, status, sort, order }: ProjectListQuery) => {
  const term = search?.trim();
  const where: Prisma.ProjectWhereInput = {
    status,
    ...(term
      ? {
          OR: [
            { name: contains(term) },
            { slug: contains(term) },
            { repoFullName: contains(term) },
            { user: { name: contains(term) } },
            { user: { email: contains(term) } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.project.findMany({
      where,
      orderBy: [projectOrder(sort, order), { id: order }],
      skip: (page - 1) * limit,
      take: limit,
      select: projectSelect,
    }),
    prisma.project.count({ where }),
  ]);
  return { items, total };
};

const setProjectStatus = async (id: number, status: 'ACTIVE' | 'SUSPENDED') => {
  const project = await prisma.project.findUnique({ where: { id }, select: { status: true } });
  if (!project) throw notFound('Project not found');
  if (project.status === status) {
    throw badRequest(
      status === 'ACTIVE' ? 'Project is already enabled' : 'Project is already disabled',
    );
  }
  return prisma.project.update({ where: { id }, data: { status }, select: projectSelect });
};

const deploymentSelect = {
  id: true,
  status: true,
  trigger: true,
  branch: true,
  commitSha: true,
  commitMessage: true,
  errorMessage: true,
  url: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
  environment: { select: { id: true, name: true } },
  project: {
    select: {
      id: true,
      name: true,
      slug: true,
      user: { select: { id: true, name: true, email: true } },
    },
  },
} as const;

const deploymentOrder = (
  sort: DeploymentListQuery['sort'],
  order: Order,
): Prisma.DeploymentOrderByWithRelationInput => {
  switch (sort) {
    case 'status':
      return { status: order };
    case 'project':
      return { project: { name: order } };
    case 'owner':
      return { project: { user: { name: nullsLast(order) } } };
    case 'branch':
      return { branch: order };
    default:
      return { createdAt: order };
  }
};

/** Every user's deployments; `user` keeps the ones of projects that user owns. */
const listDeployments = async ({
  page,
  limit,
  search,
  user,
  project,
  status,
  trigger,
  sort,
  order,
}: DeploymentListQuery) => {
  const term = search?.trim();
  const where: Prisma.DeploymentWhereInput = {
    status,
    trigger,
    projectId: project,
    ...(user ? { project: { userId: user } } : {}),
    ...(term
      ? {
          OR: [
            { branch: contains(term) },
            { commitSha: { startsWith: term.toLowerCase() } },
            { commitMessage: contains(term) },
            { project: { name: contains(term) } },
            { project: { slug: contains(term) } },
            { project: { user: { name: contains(term) } } },
            { project: { user: { email: contains(term) } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.deployment.findMany({
      where,
      orderBy: [deploymentOrder(sort, order), { id: order }],
      skip: (page - 1) * limit,
      take: limit,
      select: deploymentSelect,
    }),
    prisma.deployment.count({ where }),
  ]);
  return { items, total };
};

export const AdminService = {
  listUsers,
  suspendUser,
  unsuspendUser,
  impersonateUser,
  listProjects,
  listDeployments,
  disableProject: (id: number) => setProjectStatus(id, 'SUSPENDED'),
  enableProject: (id: number) => setProjectStatus(id, 'ACTIVE'),
};

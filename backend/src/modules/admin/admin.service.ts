import type { adminListQuerySchema } from '@deploycraft/shared';
import type { z } from 'zod';
import { prisma } from '@/core/db';
import { badRequest, conflict, forbidden, notFound } from '@/core/errors/app-error';
import type { Prisma } from '@/generated/prisma/client';
import type { IRequestUser } from '@/modules/auth';

type ListQuery = z.infer<typeof adminListQuerySchema>;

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

const listUsers = async ({ page, limit, search, status }: ListQuery) => {
  const term = search?.trim();
  const where: Prisma.UserWhereInput = {
    status,
    ...(term ? { OR: [{ name: contains(term) }, { email: contains(term) }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { id: 'desc' },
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

const listProjects = async ({ page, limit, search, status }: ListQuery) => {
  const term = search?.trim();
  const where: Prisma.ProjectWhereInput = {
    status,
    ...(term
      ? {
          OR: [
            { name: contains(term) },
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
      orderBy: { id: 'desc' },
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

export const AdminService = {
  listUsers,
  suspendUser,
  unsuspendUser,
  listProjects,
  disableProject: (id: number) => setProjectStatus(id, 'SUSPENDED'),
  enableProject: (id: number) => setProjectStatus(id, 'ACTIVE'),
};

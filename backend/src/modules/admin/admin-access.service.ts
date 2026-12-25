import type { adminPlanListQuerySchema, adminSubAdminListQuerySchema } from '@deploycraft/shared';
import type { z } from 'zod';
import { prisma } from '@/core/db';
import { conflict, notFound } from '@/core/errors/app-error';
import { Prisma } from '@/generated/prisma/client';
import { AdminAuthService } from './admin-auth.service';

// T43: sub-admins. T45: plans.

const subAdminSelect = {
  id: true,
  name: true,
  status: true,
  createdAt: true,
  adminPermission: { select: { areas: true } },
  adminCredential: { select: { email: true, lastLoginAt: true } },
} as const;

type SubAdminRow = Prisma.UserGetPayload<{ select: typeof subAdminSelect }>;
const toSubAdmin = ({ adminPermission, adminCredential, ...user }: SubAdminRow) => ({
  ...user,
  email: adminCredential?.email ?? null,
  lastLoginAt: adminCredential?.lastLoginAt ?? null,
  permissions: adminPermission?.areas ?? [],
});

const contains = (search: string) => ({ contains: search, mode: 'insensitive' as const });

const subAdminOrder = (
  { sort, order }: z.infer<typeof adminSubAdminListQuerySchema>,
): Prisma.UserOrderByWithRelationInput => {
  switch (sort) {
    case 'name':
      return { name: { sort: order, nulls: 'last' } };
    case 'email':
      return { adminCredential: { email: order } };
    case 'lastLoginAt':
      return { adminCredential: { lastLoginAt: { sort: order, nulls: 'last' } } };
    default:
      return { createdAt: order };
  }
};

const listSubAdmins = async (query: z.infer<typeof adminSubAdminListQuerySchema>) => {
  const { page, limit, search, area } = query;
  const term = search?.trim();
  const where: Prisma.UserWhereInput = {
    platformRole: 'SUB_ADMIN',
    adminCredential: { isNot: null },
    ...(term
      ? { OR: [{ name: contains(term) }, { adminCredential: { is: { email: contains(term) } } }] }
      : {}),
    ...(area ? { adminPermission: { is: { areas: { has: area } } } } : {}),
  };
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [subAdminOrder(query), { id: query.order }],
      skip: (page - 1) * limit,
      take: limit,
      select: subAdminSelect,
    }),
    prisma.user.count({ where }),
  ]);
  return { items: users.map(toSubAdmin), total };
};

const getSubAdmin = async (userId: number) =>
  toSubAdmin(
    await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: subAdminSelect }),
  );

/** T43: a new, separate admin account with its own email and password. */
const createSubAdmin = async (input: {
  name: string;
  email: string;
  password: string;
  permissions: string[];
}) => {
  const { id } = await AdminAuthService.createAccount({ ...input, role: 'SUB_ADMIN' });
  return getSubAdmin(id);
};

const loadSubAdmin = async (userId: number) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { platformRole: true, adminCredential: { select: { userId: true } } },
  });
  if (user?.platformRole !== 'SUB_ADMIN' || !user.adminCredential) {
    throw notFound('Sub-admin not found');
  }
};

/** Changes a sub-admin's areas, or sets a new password for them (which ends their sessions). */
const updateSubAdmin = async (
  userId: number,
  { permissions, password }: { permissions?: string[]; password?: string },
) => {
  await loadSubAdmin(userId);
  if (permissions) {
    await prisma.adminPermission.upsert({
      where: { userId },
      create: { userId, areas: permissions },
      update: { areas: permissions },
    });
  }
  if (password) await AdminAuthService.setPassword(userId, password);
  return getSubAdmin(userId);
};

/**
 * Removes the admin sign-in. The account stays, suspended, because its history points to it;
 * with no Google/GitHub link and no admin sign-in, nobody can sign in to it.
 */
const removeSubAdmin = async (userId: number) => {
  await loadSubAdmin(userId);
  await prisma.$transaction([
    prisma.adminPermission.deleteMany({ where: { userId } }),
    prisma.adminCredential.deleteMany({ where: { userId } }),
    prisma.user.update({
      where: { id: userId },
      data: { status: 'SUSPENDED', suspendedReason: 'Admin access removed' },
    }),
  ]);
};

// T45
const planSelect = {
  id: true,
  name: true,
  maxProjects: true,
  buildMinutes: true,
  bandwidthGb: true,
  memoryMb: true,
  cpu: true,
  createdAt: true,
  _count: { select: { users: true } },
} as const;

type PlanRow = Prisma.PlanGetPayload<{ select: typeof planSelect }>;
const toPlan = ({ cpu, _count, ...plan }: PlanRow) => ({
  ...plan,
  cpu: Number(cpu),
  users: _count.users,
});

interface PlanInput {
  name?: string;
  maxProjects?: number;
  buildMinutes?: number;
  bandwidthGb?: number;
  memoryMb?: number;
  cpu?: number;
}

const nameTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

const planOrder = ({
  sort,
  order,
}: z.infer<typeof adminPlanListQuerySchema>): Prisma.PlanOrderByWithRelationInput =>
  sort === 'users' ? { users: { _count: order } } : { [sort]: order };

const listPlans = async (query: z.infer<typeof adminPlanListQuerySchema>) => {
  const { page, limit, search } = query;
  const term = search?.trim();
  const where: Prisma.PlanWhereInput = term ? { name: contains(term) } : {};
  const [plans, total] = await Promise.all([
    prisma.plan.findMany({
      where,
      orderBy: [planOrder(query), { id: query.order }],
      skip: (page - 1) * limit,
      take: limit,
      select: planSelect,
    }),
    prisma.plan.count({ where }),
  ]);
  return { items: plans.map(toPlan), total };
};

const createPlan = async (data: Required<PlanInput>) => {
  try {
    return toPlan(await prisma.plan.create({ data, select: planSelect }));
  } catch (error) {
    if (nameTaken(error)) throw conflict('A plan with this name already exists');
    throw error;
  }
};

const updatePlan = async (id: number, data: PlanInput) => {
  const plan = await prisma.plan.findUnique({ where: { id }, select: { id: true } });
  if (!plan) throw notFound('Plan not found');
  try {
    return toPlan(await prisma.plan.update({ where: { id }, data, select: planSelect }));
  } catch (error) {
    if (nameTaken(error)) throw conflict('A plan with this name already exists');
    throw error;
  }
};

const deletePlan = async (id: number) => {
  const plan = await prisma.plan.findUnique({
    where: { id },
    select: { _count: { select: { users: true } } },
  });
  if (!plan) throw notFound('Plan not found');
  if (plan._count.users > 0) {
    throw conflict(`This plan is in use by ${plan._count.users} user(s) and cannot be deleted`);
  }
  await prisma.plan.delete({ where: { id } });
};

export const AdminAccessService = {
  listSubAdmins,
  createSubAdmin,
  updateSubAdmin,
  removeSubAdmin,
  listPlans,
  createPlan,
  updatePlan,
  deletePlan,
};

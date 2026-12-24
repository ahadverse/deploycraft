import type { Prisma } from '@/generated/prisma/client';
import type { PaginationQuery } from '@deploycraft/shared';
import { prisma } from '@/core/db';

export interface AdminAuditFilters {
  project?: number;
  action?: string;
  actor?: number;
  isAdmin?: boolean;
  from?: string;
  to?: string;
}

const auditLogSelect = {
  id: true,
  actorId: true,
  ownerId: true,
  projectId: true,
  isAdmin: true,
  action: true,
  resourceType: true,
  resourceId: true,
  before: true,
  after: true,
  ip: true,
  ts: true,
  prevHash: true,
  currentHash: true,
} as const;

const buildWhere = (filters: AdminAuditFilters) => {
  const where: Prisma.AuditLogWhereInput & { projectId?: number } = {};
  if (filters.project !== undefined) where.projectId = filters.project;
  if (filters.action) where.action = filters.action;
  if (filters.actor !== undefined) where.actorId = filters.actor;
  if (filters.isAdmin !== undefined) where.isAdmin = filters.isAdmin;
  if (filters.from || filters.to) {
    where.ts = {
      ...(filters.from ? { gte: new Date(filters.from) } : {}),
      ...(filters.to ? { lte: new Date(filters.to) } : {}),
    };
  }
  return where;
};

const listAdminAuditLogs = async (
  { page, limit }: PaginationQuery,
  filters: AdminAuditFilters,
) => {
  const where = buildWhere(filters);
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { ts: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: auditLogSelect,
    }),
    prisma.auditLog.count({ where }),
  ]);
  return { items, total };
};

const exportAdminAuditLogs = async (filters: AdminAuditFilters) => {
  const items = await prisma.auditLog.findMany({
    where: buildWhere(filters),
    orderBy: { ts: 'desc' },
    select: auditLogSelect,
  });
  const escape = (value: unknown) => {
    let text: string;
    if (value === null || value === undefined) {
      text = '';
    } else if (typeof value === 'string') {
      text = value;
    } else if (
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      typeof value === 'bigint'
    ) {
      text = String(value);
    } else {
      text = JSON.stringify(value);
    }
    return `"${text.replaceAll('"', '""')}"`;
  };
  const header =
    'id,ts,actorId,ownerId,projectId,isAdmin,action,resourceType,resourceId,ip,before,after';
  const lines = items.map((item) =>
    [
      item.id.toString(),
      item.ts.toISOString(),
      item.actorId,
      item.ownerId,
      item.projectId,
      item.isAdmin,
      item.action,
      item.resourceType,
      item.resourceId?.toString() ?? '',
      item.ip,
      JSON.stringify(item.before ?? null),
      JSON.stringify(item.after ?? null),
    ]
      .map(escape)
      .join(','),
  );
  return [header, ...lines].join('\n');
};

export const AdminAuditService = {
  listAdminAuditLogs,
  exportAdminAuditLogs,
};
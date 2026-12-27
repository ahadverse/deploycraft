import type { Prisma } from '@/generated/prisma/client';
import type { PaginationQuery } from '@deploycraft/shared';
import { prisma } from '@/core/db';
import type { IRequestUser } from '@/modules/auth';
import { computeAuditHash } from './audit.hash';
import type { CreateAuditLogInput, ListAuditFilters, VerifyChainResult } from './audit.types';

const AUDIT_CHAIN_LOCK_ID = 7001201;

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

const toJsonInput = (v: unknown): Prisma.InputJsonValue | undefined => {
  if (v === null || v === undefined) return undefined;
  return v;
};

const createAuditLog = async (input: CreateAuditLogInput) => {
  return prisma.$transaction(
    async (tx) => {
      // $executeRaw: the lock function returns void, which $queryRaw cannot read back.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_ID})`;
      const last = await tx.auditLog.findFirst({
        orderBy: { id: 'desc' },
        select: { currentHash: true },
      });
      const prevHash = last?.currentHash ?? null;
      const ts = new Date();
      const resourceIdBig = input.resourceId != null ? BigInt(input.resourceId) : null;
      const currentHash = computeAuditHash({
        prevHash,
        actorId: input.actorId,
        ownerId: input.ownerId ?? null,
        isAdmin: input.isAdmin,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: resourceIdBig !== null ? resourceIdBig.toString() : null,
        before: input.before,
        after: input.after,
        ip: input.ip ?? null,
        ts: ts.toISOString(),
      });
      return tx.auditLog.create({
        data: {
          actorId: input.actorId,
          ownerId: input.ownerId ?? null,
          projectId: input.projectId ?? null,
          isAdmin: input.isAdmin,
          action: input.action,
          resourceType: input.resourceType,
          resourceId: resourceIdBig,
          before: toJsonInput(input.before),
          after: toJsonInput(input.after),
          ip: input.ip ?? null,
          ts,
          prevHash,
          currentHash,
        },
        select: auditLogSelect,
      });
    },
    { timeout: 10_000 },
  );
};

const verifyChain = async (fromId?: bigint, toId?: bigint): Promise<VerifyChainResult> => {
  let expectedPrev: string | null = null;
  if (fromId !== undefined) {
    const prior = await prisma.auditLog.findFirst({
      where: { id: { lt: fromId } },
      orderBy: { id: 'desc' },
      select: { currentHash: true },
    });
    expectedPrev = prior?.currentHash ?? null;
  }
  const idFilter: Prisma.BigIntFilter | undefined =
    fromId !== undefined || toId !== undefined
      ? {
          ...(fromId !== undefined ? { gte: fromId } : {}),
          ...(toId !== undefined ? { lte: toId } : {}),
        }
      : undefined;
  const logs = await prisma.auditLog.findMany({
    where: idFilter ? { id: idFilter } : {},
    orderBy: { id: 'asc' },
  });
  let checked = 0;
  for (const log of logs) {
    if (log.prevHash !== expectedPrev) {
      return { valid: false, checked, brokenAt: log.id, reason: 'prevHash mismatch' };
    }
    const recomputed = computeAuditHash({
      prevHash: log.prevHash,
      actorId: log.actorId,
      ownerId: log.ownerId,
      isAdmin: log.isAdmin,
      action: log.action,
      resourceType: log.resourceType,
      resourceId: log.resourceId !== null ? log.resourceId.toString() : null,
      before: log.before,
      after: log.after,
      ip: log.ip,
      ts: log.ts.toISOString(),
    });
    if (recomputed !== log.currentHash) {
      return { valid: false, checked, brokenAt: log.id, reason: 'currentHash mismatch' };
    }
    expectedPrev = log.currentHash;
    checked += 1;
  }
  return { valid: true, checked };
};

const buildWhere = (reqUser: IRequestUser, filters: ListAuditFilters) => {
  const where: Prisma.AuditLogWhereInput & { projectId?: number } = {};
  if (reqUser.role !== 'SUPER_ADMIN') where.ownerId = reqUser.userId;
  if (filters.project !== undefined) where.projectId = filters.project;
  if (filters.action) where.action = filters.action;
  if (filters.from || filters.to) {
    where.ts = {
      ...(filters.from ? { gte: new Date(filters.from) } : {}),
      ...(filters.to ? { lte: new Date(filters.to) } : {}),
    };
  }
  return where;
};

const listAuditLogs = async (
  reqUser: IRequestUser,
  { page, limit }: PaginationQuery,
  filters: ListAuditFilters,
) => {
  const where = buildWhere(reqUser, filters);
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

const exportAuditLogs = async (reqUser: IRequestUser, filters: ListAuditFilters) => {
  const where = buildWhere(reqUser, filters);
  const items = await prisma.auditLog.findMany({
    where,
    orderBy: { ts: 'desc' },
    select: auditLogSelect,
  });
  const escape = (value: string | number | boolean | null) =>
    `"${String(value ?? '').replaceAll('"', '""')}"`;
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

export const AuditService = {
  createAuditLog,
  verifyChain,
  listAuditLogs,
  exportAuditLogs,
};

import type { Request, Response } from 'express';
import { auditQuerySchema } from '@deploycraft/shared';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { sendPaginated } from '@/core/http/api-response';
import { AdminAuditService } from './admin-audit.service';

const parseAdminFilters = (req: Request) => {
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) throw badRequest('Invalid query', parsed.error.issues);
  const { page, limit, project, action, from, to } = parsed.data;
  const actorRaw = req.query.actor;
  const actor = actorRaw === undefined ? undefined : Number(actorRaw);
  if (actor !== undefined && (!Number.isInteger(actor) || actor <= 0)) {
    throw badRequest('actor must be a positive integer');
  }
  const isAdminRaw = req.query.isAdmin;
  if (isAdminRaw !== undefined && isAdminRaw !== 'true' && isAdminRaw !== 'false') {
    throw badRequest('isAdmin must be true or false');
  }
  const isAdmin = isAdminRaw === undefined ? undefined : isAdminRaw === 'true';
  return { page, limit, filters: { project, action, actor, isAdmin, from, to } };
};

const listAdminAuditLogs = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const { page, limit, filters } = parseAdminFilters(req);
  const { items, total } = await AdminAuditService.listAdminAuditLogs({ page, limit }, filters);
  sendPaginated(res, items, { page, limit }, total);
});

const exportAdminAuditLogs = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const { filters } = parseAdminFilters(req);
  const csv = await AdminAuditService.exportAdminAuditLogs(filters);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="admin-audit-logs.csv"');
  res.status(200).send(csv);
});

export const AdminAuditController = {
  listAdminAuditLogs,
  exportAdminAuditLogs,
};

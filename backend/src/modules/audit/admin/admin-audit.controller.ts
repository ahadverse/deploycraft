import type { Request, Response } from 'express';
import { adminAuditListQuerySchema } from '@deploycraft/shared';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { sendPaginated } from '@/core/http/api-response';
import { AdminAuditService } from './admin-audit.service';

const parseAdminFilters = (req: Request) => {
  const parsed = adminAuditListQuerySchema.safeParse(req.query);
  if (!parsed.success) throw badRequest('Invalid query', parsed.error.issues);
  const { page, limit, sort, order, isAdmin, ...filters } = parsed.data;
  return {
    page,
    limit,
    sort: { sort, order },
    filters: { ...filters, isAdmin: isAdmin === undefined ? undefined : isAdmin === 'true' },
  };
};

const listAdminAuditLogs = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const { page, limit, filters, sort } = parseAdminFilters(req);
  const { items, total } = await AdminAuditService.listAdminAuditLogs(
    { page, limit },
    filters,
    sort,
  );
  sendPaginated(res, items, { page, limit }, total);
});

const exportAdminAuditLogs = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const { filters, sort } = parseAdminFilters(req);
  const csv = await AdminAuditService.exportAdminAuditLogs(filters, sort);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="admin-audit-logs.csv"');
  res.status(200).send(csv);
});

export const AdminAuditController = {
  listAdminAuditLogs,
  exportAdminAuditLogs,
};

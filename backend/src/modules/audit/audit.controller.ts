import type { Request, Response } from 'express';
import { auditQuerySchema } from '@deploycraft/shared';
import { badRequest, unauthorized } from '@/core/errors/app-error';
import { catchAsync } from '@/core/http/catch-async';
import { sendPaginated } from '@/core/http/api-response';
import { AuditService } from './audit.service';

const listAuditLogs = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) throw badRequest('Invalid query', parsed.error.issues);
  const { page, limit, project, action, from, to } = parsed.data;
  const { items, total } = await AuditService.listAuditLogs(
    user,
    { page, limit },
    { project, action, from, to },
  );
  sendPaginated(res, items, { page, limit }, total);
});

const exportAuditLogs = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  if (!user) throw unauthorized();
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) throw badRequest('Invalid query', parsed.error.issues);
  const { project, action, from, to } = parsed.data;
  const csv = await AuditService.exportAuditLogs(user, { project, action, from, to });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="audit-logs.csv"');
  res.status(200).send(csv);
});

export const AuditController = {
  listAuditLogs,
  exportAuditLogs,
};

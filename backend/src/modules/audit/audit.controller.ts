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

export const AuditController = {
  listAuditLogs,
};
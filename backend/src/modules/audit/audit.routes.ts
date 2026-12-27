import { Router } from 'express';
import { checkAuth } from '@/modules/auth';
import { AuditController } from './audit.controller';

const router = Router();

router.get('/me/audit-logs', checkAuth(), AuditController.listAuditLogs);
router.get('/me/audit-logs/export', checkAuth(), AuditController.exportAuditLogs);

export const AuditRoutes = router;

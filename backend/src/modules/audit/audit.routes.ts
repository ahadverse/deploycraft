import { Router } from 'express';
import { checkAuth } from '@/modules/auth';
import { AuditController } from './audit.controller';

const router = Router();

router.get('/me/audit-logs', checkAuth(), AuditController.listAuditLogs);

export const AuditRoutes = router;
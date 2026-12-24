import { Router } from 'express';
import { requireAdmin } from '@/modules/auth';
import { AdminAuditController } from './admin-audit.controller';

const router = Router();

router.get('/admin/audit-logs', requireAdmin(), AdminAuditController.listAdminAuditLogs);
router.get('/admin/audit-logs/export', requireAdmin(), AdminAuditController.exportAdminAuditLogs);

export const AdminAuditRoutes = router;

import { Router } from 'express';
import { checkAuth } from '@/modules/auth';
import { AdminAuditController } from './admin-audit.controller';

const router = Router();

router.get(
  '/admin/audit-logs',
  checkAuth('SUPER_ADMIN', 'SUB_ADMIN'),
  AdminAuditController.listAdminAuditLogs,
);
router.get(
  '/admin/audit-logs/export',
  checkAuth('SUPER_ADMIN', 'SUB_ADMIN'),
  AdminAuditController.exportAdminAuditLogs,
);

export const AdminAuditRoutes = router;
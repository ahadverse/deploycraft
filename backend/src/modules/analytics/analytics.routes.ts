import { Router } from 'express';
import { checkAuth } from '@/modules/auth';
import { AnalyticsController } from './analytics.controller';

const router = Router();

router.get('/projects/:id/analytics/dora', checkAuth(), AnalyticsController.getDora);
router.get('/usage', checkAuth(), AnalyticsController.getAccountUsage);
router.get('/projects/:id/analytics/usage', checkAuth(), AnalyticsController.getUsage);

export const AnalyticsRoutes = router;

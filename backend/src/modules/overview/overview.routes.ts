import { Router } from 'express';
import { checkAuth } from '@/modules/auth';
import { OverviewController } from './overview.controller';

const router = Router();

router.get('/me/overview', checkAuth(), OverviewController.getOverview);

export const OverviewRoutes = router;

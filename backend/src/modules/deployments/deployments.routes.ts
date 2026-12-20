import { Router } from 'express';
import { checkAuth } from '@/modules/auth';
import { DeploymentController } from './deployments.controller';

const router = Router();
router.get('/deployments/:id/logs/stream', checkAuth(), DeploymentController.streamLogs);

export const DeploymentRoutes = router;

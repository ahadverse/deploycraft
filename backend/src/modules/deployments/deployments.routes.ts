import { createDeploymentSchema, rollbackSchema } from '@deploycraft/shared';
import { Router } from 'express';
import { validateRequest } from '@/core/http/validate-request';
import { checkAuth } from '@/modules/auth';
import { DeploymentController } from './deployments.controller';

const router = Router();

router.get('/projects/:id/deployments', checkAuth(), DeploymentController.list);
router.post(
  '/projects/:id/deployments',
  checkAuth(),
  validateRequest(createDeploymentSchema),
  DeploymentController.create,
);
router.get('/deployments/:id', checkAuth(), DeploymentController.get);
router.get('/deployments/:id/logs/stream', checkAuth(), DeploymentController.streamLogs);
router.get('/deployments/:id/runtime-logs', checkAuth(), DeploymentController.runtimeLogs);
router.post('/deployments/:id/cancel', checkAuth(), DeploymentController.cancel);
router.post('/deployments/:id/retry', checkAuth(), DeploymentController.retry);
router.post('/deployments/:id/redeploy', checkAuth(), DeploymentController.redeploy);
router.post(
  '/deployments/:id/rollback',
  checkAuth(),
  validateRequest(rollbackSchema),
  DeploymentController.rollback,
);

export const DeploymentRoutes = router;

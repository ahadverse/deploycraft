import { createDeploymentSchema } from '@deploycraft/shared';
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

export const DeploymentRoutes = router;

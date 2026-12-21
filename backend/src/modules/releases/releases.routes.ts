import { Router } from 'express';
import {
  createReleaseSchema,
  linkDeploymentSchema,
  updateReleaseSchema,
} from '@deploycraft/shared';
import { validateRequest } from '@/core/http/validate-request';
import { checkAuth } from '@/modules/auth';
import { ReleaseController } from './releases.controller';

const router = Router();

router.get('/projects/:projectId/releases', checkAuth(), ReleaseController.listReleases);
router.post(
  '/projects/:projectId/releases',
  checkAuth(),
  validateRequest(createReleaseSchema),
  ReleaseController.createRelease,
);
router.get('/releases/:id', checkAuth(), ReleaseController.getRelease);
router.patch(
  '/releases/:id',
  checkAuth(),
  validateRequest(updateReleaseSchema),
  ReleaseController.updateRelease,
);
router.delete('/releases/:id', checkAuth(), ReleaseController.deleteRelease);
router.post('/releases/:id/publish', checkAuth(), ReleaseController.publishRelease);
router.post(
  '/releases/:id/deployments',
  checkAuth(),
  validateRequest(linkDeploymentSchema),
  ReleaseController.linkDeployment,
);
router.delete(
  '/releases/:id/deployments/:deploymentId',
  checkAuth(),
  ReleaseController.unlinkDeployment,
);

export const ReleaseRoutes = router;

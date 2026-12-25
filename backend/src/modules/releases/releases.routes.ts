import { Router } from 'express';
import { createReleaseSchema, linkDeploymentSchema } from '@deploycraft/shared';
import { ReleaseController, releaseEditSchema } from './releases.controller';
import { validateRequest } from '@/core/http/validate-request';
import { checkAuth } from '@/modules/auth';

const router = Router();

router.get('/projects/:projectId/releases', checkAuth(), ReleaseController.listReleases);
router.post(
  '/projects/:projectId/releases',
  checkAuth(),
  validateRequest(createReleaseSchema),
  ReleaseController.createRelease,
);
router.get('/releases/:id', checkAuth(), ReleaseController.getRelease);
// T61
router.get('/releases/:id/trace', checkAuth(), ReleaseController.getTrace);
router.patch(
  '/releases/:id',
  checkAuth(),
  validateRequest(releaseEditSchema),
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

router.get('/releases/:id/checklist', checkAuth(), ReleaseController.listChecklist);
router.post('/releases/:id/checklist', checkAuth(), ReleaseController.addChecklistItem);
router.patch('/checklist-items/:id', checkAuth(), ReleaseController.updateChecklistItem);
router.delete('/checklist-items/:id', checkAuth(), ReleaseController.deleteChecklistItem);

export const ReleaseRoutes = router;

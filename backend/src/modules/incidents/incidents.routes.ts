import { Router } from 'express';
import { createIncidentSchema, updateIncidentSchema } from '@deploycraft/shared';
import { validateRequest } from '@/core/http/validate-request';
import { checkAuth } from '@/modules/auth';
import { IncidentController } from './incidents.controller';

const router = Router();

router.get('/projects/:projectId/incidents', checkAuth(), IncidentController.listIncidents);
router.post(
  '/projects/:projectId/incidents',
  checkAuth(),
  validateRequest(createIncidentSchema),
  IncidentController.createIncident,
);
router.get('/incidents/:id', checkAuth(), IncidentController.getIncident);
router.patch(
  '/incidents/:id',
  checkAuth(),
  validateRequest(updateIncidentSchema),
  IncidentController.updateIncident,
);
router.delete('/incidents/:id', checkAuth(), IncidentController.deleteIncident);

export const IncidentRoutes = router;
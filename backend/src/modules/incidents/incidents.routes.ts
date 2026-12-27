import { Router } from 'express';
import {
  createIncidentSchema,
  incidentCommentSchema,
  savePostmortemSchema,
  updateIncidentSchema,
} from '@deploycraft/shared';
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
// T33
router.get('/incidents/:id/events', checkAuth(), IncidentController.listEvents);
router.post(
  '/incidents/:id/events',
  checkAuth(),
  validateRequest(incidentCommentSchema),
  IncidentController.addComment,
);

// T62
router.get('/incidents/:id/postmortem', checkAuth(), IncidentController.getPostmortem);
router.put(
  '/incidents/:id/postmortem',
  checkAuth(),
  validateRequest(savePostmortemSchema),
  IncidentController.savePostmortem,
);

export const IncidentRoutes = router;

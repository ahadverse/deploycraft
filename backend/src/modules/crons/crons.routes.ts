import { Router } from 'express';
import { createCronSchema, updateCronSchema } from '@deploycraft/shared';
import { validateRequest } from '@/core/http/validate-request';
import { checkAuth } from '@/modules/auth';
import { CronsController } from './crons.controller';

const router = Router();

router.get('/environments/:id/crons', checkAuth(), CronsController.listCrons);
router.post(
  '/environments/:id/crons',
  checkAuth(),
  validateRequest(createCronSchema),
  CronsController.createCron,
);
router.patch(
  '/crons/:id',
  checkAuth(),
  validateRequest(updateCronSchema),
  CronsController.updateCron,
);
router.delete('/crons/:id', checkAuth(), CronsController.deleteCron);
router.get('/crons/:id/runs', checkAuth(), CronsController.listCronRuns);

export const CronsRoutes = router;

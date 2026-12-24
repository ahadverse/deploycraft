import { createDomainSchema, updateDomainSchema } from '@deploycraft/shared';
import { Router } from 'express';
import { validateRequest } from '@/core/http/validate-request';
import { checkAuth } from '@/modules/auth';
import { DomainController } from './domains.controller';

const router = Router();

router.get('/projects/:id/domains', checkAuth(), DomainController.list);
router.post(
  '/projects/:id/domains',
  checkAuth(),
  validateRequest(createDomainSchema),
  DomainController.add,
);
router.post('/domains/:id/verify', checkAuth(), DomainController.verify);
router.patch(
  '/domains/:id',
  checkAuth(),
  validateRequest(updateDomainSchema),
  DomainController.update,
);
router.delete('/domains/:id', checkAuth(), DomainController.remove);

export const DomainRoutes = router;

/** Mounted outside /api/v1 and not behind Caddy's public routes: only Caddy calls it. */
export const CaddyAskRoutes = Router().get('/internal/caddy/ask', DomainController.caddyAsk);

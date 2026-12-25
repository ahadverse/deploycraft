import { createNotificationSchema, updateNotificationSchema } from '@deploycraft/shared';
import { Router } from 'express';
import { validateRequest } from '@/core/http/validate-request';
import { checkAuth } from '@/modules/auth';
import { NotificationController } from './notifications.controller';

const router = Router();

router.get('/notifications', checkAuth(), NotificationController.list);
router.post(
  '/notifications',
  checkAuth(),
  validateRequest(createNotificationSchema),
  NotificationController.create,
);
router.patch(
  '/notifications/:id',
  checkAuth(),
  validateRequest(updateNotificationSchema),
  NotificationController.update,
);
router.delete('/notifications/:id', checkAuth(), NotificationController.remove);
router.post('/notifications/:id/test', checkAuth(), NotificationController.test);

export const NotificationRoutes = router;

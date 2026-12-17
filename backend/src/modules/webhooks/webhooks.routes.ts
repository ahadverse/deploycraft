import express, { Router } from 'express';
import { WebhooksController } from './webhooks.controller';

const router = Router();

router.post(
  '/github',
  express.raw({ type: 'application/json', limit: '1mb' }),
  WebhooksController.github,
);

export const WebhooksRoutes = router;

import type { Request, Response } from 'express';
import { catchAsync } from '@/core/http/catch-async';
import { handleGithubDelivery } from './webhooks.service';

const github = catchAsync(async (req: Request, res: Response) => {
  const result = await handleGithubDelivery({
    signature: req.header('x-hub-signature-256'),
    event: req.header('x-github-event'),
    deliveryId: req.header('x-github-delivery'),
    rawBody: req.body as Buffer,
  });
  res.status(200).json(result);
});

export const WebhooksController = { github };
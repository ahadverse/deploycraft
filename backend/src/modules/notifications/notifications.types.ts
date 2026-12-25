import type { z } from 'zod';
import type { notificationEventSchema } from '@deploycraft/shared';

export type { NotificationChannel } from '@deploycraft/shared';
export type NotificationEvent = z.infer<typeof notificationEventSchema>;

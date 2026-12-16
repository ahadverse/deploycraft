import type { z } from 'zod';
import type { notificationChannelSchema } from '../schemas/resources';

export type NotificationChannel = z.infer<typeof notificationChannelSchema>;

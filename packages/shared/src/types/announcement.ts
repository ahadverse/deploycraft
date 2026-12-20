import type { z } from 'zod';
import type { announcementSchema } from '../schemas/resources';

export type Announcement = z.infer<typeof announcementSchema>;

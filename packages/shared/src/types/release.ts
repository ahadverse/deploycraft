import type { z } from 'zod';
import type { releaseSchema, checklistItemSchema } from '../schemas/resources';

export type Release = z.infer<typeof releaseSchema>;
export type ChecklistItem = z.infer<typeof checklistItemSchema>;

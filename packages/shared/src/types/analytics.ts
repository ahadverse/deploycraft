import type { z } from 'zod';
import type { doraSchema, usageSchema } from '../schemas/resources';

export type DoraMetrics = z.infer<typeof doraSchema>;
export type UsageRow = z.infer<typeof usageSchema>;

import type { z } from 'zod';
import type { cronJobSchema, cronRunSchema } from '../schemas/resources';

export type CronJob = z.infer<typeof cronJobSchema>;
export type CronRun = z.infer<typeof cronRunSchema>;

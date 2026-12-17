import type { z } from 'zod';
import type { planSchema } from '../schemas/auth';

export type Plan = z.infer<typeof planSchema>;

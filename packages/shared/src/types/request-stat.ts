import type { z } from 'zod';
import type { requestStatSchema, usageSchema, doraSchema } from '../schemas/resources';

export type RequestStat = z.infer<typeof requestStatSchema>;
export type Usage = z.infer<typeof usageSchema>;
export type Dora = z.infer<typeof doraSchema>;

import type { z } from 'zod';
import type { abuseReportSchema } from '../schemas/resources';

export type AbuseReport = z.infer<typeof abuseReportSchema>;

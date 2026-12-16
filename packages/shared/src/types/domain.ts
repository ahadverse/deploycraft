import type { z } from 'zod';
import type { domainSchema } from '../schemas/resources';

export type Domain = z.infer<typeof domainSchema>;

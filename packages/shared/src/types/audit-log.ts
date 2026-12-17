import type { z } from 'zod';
import type { auditLogSchema } from '../schemas/resources';

export type AuditLog = z.infer<typeof auditLogSchema>;

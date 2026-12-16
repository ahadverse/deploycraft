import type { z } from 'zod';
import type { incidentSchema, incidentEventSchema, postmortemSchema } from '../schemas/resources';

export type Incident = z.infer<typeof incidentSchema>;
export type IncidentEvent = z.infer<typeof incidentEventSchema>;
export type Postmortem = z.infer<typeof postmortemSchema>;

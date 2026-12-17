import type { z } from 'zod';
import type { buildJobSchema, deploymentEventSchema } from '../schemas/build';

export type BuildJob = z.infer<typeof buildJobSchema>;
export type DeploymentEvent = z.infer<typeof deploymentEventSchema>;

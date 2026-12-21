import type { z } from 'zod';
import type { deploymentSchema, deploymentStepSchema } from '../schemas/resources';

export type Deployment = z.infer<typeof deploymentSchema>;
export type DeploymentStep = z.infer<typeof deploymentStepSchema>;

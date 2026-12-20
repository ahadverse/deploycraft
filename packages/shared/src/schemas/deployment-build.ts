import { z } from 'zod';
import { idSchema } from './fields';

export const DEPLOYMENT_BUILD_QUEUE = 'deployment-builds';

export const deploymentBuildJobSchema = z.object({
  deploymentId: idSchema,
});

export type DeploymentBuildJob = z.infer<typeof deploymentBuildJobSchema>;

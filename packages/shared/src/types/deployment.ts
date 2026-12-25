import type { z } from 'zod';
import type { deploymentSchema, deploymentStepSchema } from '../schemas/resources';

export type Deployment = z.infer<typeof deploymentSchema>;
export type DeploymentStep = z.infer<typeof deploymentStepSchema>;

/** T60: one line an app printed while running. */
export type RuntimeLogLine = {
  /** ISO time the line was written. */
  ts: string;
  line: string;
};

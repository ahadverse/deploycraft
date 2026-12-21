import type { z } from 'zod';
import type { projectSchema, environmentSchema, envVarSchema } from '../schemas/resources';

export type Project = z.infer<typeof projectSchema>;
export type Environment = z.infer<typeof environmentSchema>;
export type EnvVar = z.infer<typeof envVarSchema>;

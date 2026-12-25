import type { z } from 'zod';
import type {
  deploymentStatusSchema,
  deploymentTriggerSchema,
  incidentSeveritySchema,
  incidentStatusSchema,
  releaseStatusSchema,
} from '../schemas/enums';
import type { releaseSchema, checklistItemSchema } from '../schemas/resources';

export type Release = z.infer<typeof releaseSchema>;
export type ChecklistItem = z.infer<typeof checklistItemSchema>;

/** T61: a release, its deployments, and the incidents each deployment caused. */
export type ReleaseTraceIncident = {
  id: number;
  title: string;
  severity: z.infer<typeof incidentSeveritySchema>;
  status: z.infer<typeof incidentStatusSchema>;
  startedAt: string;
  resolvedAt: string | null;
};

export type ReleaseTraceDeployment = {
  id: number;
  commitSha: string;
  commitMessage: string | null;
  branch: string;
  trigger: z.infer<typeof deploymentTriggerSchema>;
  status: z.infer<typeof deploymentStatusSchema>;
  url: string | null;
  environmentName: string;
  createdAt: string;
  finishedAt: string | null;
  incidents: ReleaseTraceIncident[];
};

export type ReleaseTrace = {
  id: number;
  projectId: number;
  projectName: string;
  version: string;
  title: string | null;
  status: z.infer<typeof releaseStatusSchema>;
  publishedAt: string | null;
  createdAt: string;
  deployments: ReleaseTraceDeployment[];
};

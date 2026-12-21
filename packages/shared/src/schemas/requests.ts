import { z } from 'zod';
import {
  abuseReportStatusSchema,
  announcementTypeSchema,
  channelTypeSchema,
  deploymentStatusSchema,
  incidentSeveritySchema,
  incidentStatusSchema,
  notificationEventSchema,
  releaseStatusSchema,
  userStatusSchema,
} from './enums';
import { dateTimeSchema, idSchema } from './fields';
import { paginationQuerySchema } from './pagination';

// What clients send: request bodies, then list queries.
const text = (max: number) => z.string().trim().min(1).max(max);
/** A setting that can be left out, or cleared with null. */
const setting = (max: number) => text(max).nullable().optional();
const queryId = z.coerce.number().int().positive();
// Git's own rules. The name also ends up in a GitHub API path, so ".." must never pass.
const branchName = text(100).refine(
  (name) => !/[\s~^:?*[\\]|\.\.|@\{|\/\/|\/\.|^[-/.]|[/.]$|\.lock$/.test(name),
  'Not a valid branch name',
);

export const envVarInputSchema = z.object({
  key: z
    .string()
    .max(100)
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Letters, digits and _ only'),
  /** Leave out to keep the stored value of an existing secret. */
  value: z.string().max(10_000).optional(),
  isSecret: z.boolean().default(false),
});

const buildSettings = {
  framework: setting(50),
  installCommand: setting(255),
  buildCommand: setting(255),
  outputDirectory: setting(255),
  rootDirectory: setting(255),
  nodeVersion: setting(20),
};

export const createProjectSchema = z.object({
  name: text(100),
  repoFullName: z
    .string()
    .max(200)
    .regex(/^[\w.-]+\/[\w.-]+$/, 'Use owner/name'),
  defaultBranch: branchName.default('main'),
  ...buildSettings,
  envVars: z.array(envVarInputSchema).max(100).default([]),
});
export const updateProjectSchema = z.object({ name: text(100).optional(), ...buildSettings });
export const createEnvironmentSchema = z.object({ name: text(100), branch: branchName });
export const updateEnvironmentSchema = z.object({ branch: branchName });
export const saveEnvSchema = z.object({ variables: z.array(envVarInputSchema).max(100) });

export const createDeploymentSchema = z.object({
  environmentId: idSchema,
  commitSha: z
    .string()
    .regex(/^[0-9a-f]{7,40}$/)
    .optional(),
});
export const rollbackSchema = z.object({ reason: text(1000) });

export const createCronSchema = z.object({ schedule: text(100), target: text(500) });
export const updateCronSchema = z.object({
  schedule: text(100).optional(),
  enabled: z.boolean().optional(),
});

export const createDomainSchema = z.object({ hostname: z.hostname(), environmentId: idSchema });
export const updateDomainSchema = z.object({
  environmentId: idSchema.optional(),
  redirectTo: setting(255),
});

export const createReleaseSchema = z.object({
  version: text(50),
  title: setting(200),
  tag: setting(100),
  notes: setting(10_000),
});
export const updateReleaseSchema = z.object({
  title: setting(200),
  tag: setting(100),
  notes: setting(10_000),
  status: releaseStatusSchema.optional(),
});
export const linkDeploymentSchema = z.object({ deploymentId: idSchema });
export const createChecklistItemSchema = z.object({ title: text(255) });
export const updateChecklistItemSchema = z.object({ checked: z.boolean() });

export const createIncidentSchema = z.object({
  title: text(255),
  description: setting(10_000),
  severity: incidentSeveritySchema,
  environmentId: idSchema,
  /** Defaults to the environment's live deployment. */
  deploymentId: idSchema.optional(),
});
export const updateIncidentSchema = z.object({
  status: incidentStatusSchema.optional(),
  severity: incidentSeveritySchema.optional(),
});
export const incidentCommentSchema = z.object({ message: text(10_000) });
export const savePostmortemSchema = z.object({
  rootCause: setting(10_000),
  lessons: setting(10_000),
  actionItems: setting(10_000),
  resolution: setting(10_000),
});
export const statusPageSchema = z.object({ enabled: z.boolean() });

export const createNotificationSchema = z.object({
  channel: channelTypeSchema,
  target: text(500),
  events: z.array(notificationEventSchema).min(1),
});
export const updateNotificationSchema = createNotificationSchema
  .pick({ target: true, events: true })
  .partial();

export const createApiTokenSchema = z.object({ name: text(100) });

export const suspendSchema = z.object({ reason: text(1000) });
export const createSubAdminSchema = z.object({ userId: idSchema });
export const createPlanSchema = z.object({
  name: text(50),
  maxProjects: z.number().int().min(0),
  buildMinutes: z.number().int().min(0),
  bandwidthGb: z.number().int().min(0),
  memoryMb: z.number().int().positive(),
  cpu: z.number().positive(),
});
export const updatePlanSchema = createPlanSchema.partial();
export const changeUserPlanSchema = z.object({ planId: idSchema });
export const createAnnouncementSchema = z.object({
  message: text(2000),
  type: announcementTypeSchema,
  startsAt: dateTimeSchema,
  endsAt: dateTimeSchema.optional(),
});
export const reportDecisionSchema = z.object({
  status: abuseReportStatusSchema.exclude(['PENDING']),
  note: setting(2000),
});

export const deploymentListQuerySchema = paginationQuerySchema.extend({
  environment: queryId.optional(),
  status: deploymentStatusSchema.optional(),
  branch: z.string().optional(),
});
export const releaseListQuerySchema = paginationQuerySchema.extend({
  from: dateTimeSchema.optional(),
  to: dateTimeSchema.optional(),
});
export const incidentListQuerySchema = paginationQuerySchema.extend({
  status: incidentStatusSchema.optional(),
  severity: incidentSeveritySchema.optional(),
  environment: queryId.optional(),
});
export const adminListQuerySchema = paginationQuerySchema.extend({
  search: z.string().max(100).optional(),
  status: userStatusSchema.optional(),
});
export const auditQuerySchema = paginationQuerySchema.extend({
  project: queryId.optional(),
  action: z.string().max(100).optional(),
  from: dateTimeSchema.optional(),
  to: dateTimeSchema.optional(),
});
export const rangeQuerySchema = z.object({ range: z.enum(['24h', '7d', '30d']).default('7d') });
export const compareQuerySchema = z.object({ a: queryId, b: queryId });

import { z } from 'zod';
import {
  abuseReportStatusSchema,
  announcementTypeSchema,
  channelTypeSchema,
  cronRunStatusSchema,
  deploymentStatusSchema,
  deploymentStepNameSchema,
  deploymentStepStatusSchema,
  deploymentTriggerSchema,
  domainSslStatusSchema,
  environmentStatusSchema,
  incidentEventTypeSchema,
  incidentSeveritySchema,
  incidentStatusSchema,
  notificationEventSchema,
  projectStatusSchema,
  releaseStatusSchema,
} from './enums';
import { bigIdSchema, dateTimeSchema, idSchema } from './fields';

// What the API sends back.
export const projectSchema = z.object({
  id: idSchema,
  userId: idSchema,
  name: z.string(),
  slug: z.string(),
  repoFullName: z.string(),
  repoPrivate: z.boolean(),
  defaultBranch: z.string(),
  framework: z.string().nullable(),
  installCommand: z.string().nullable(),
  buildCommand: z.string().nullable(),
  outputDirectory: z.string().nullable(),
  rootDirectory: z.string().nullable(),
  nodeVersion: z.string().nullable(),
  status: projectStatusSchema,
  statusPageEnabled: z.boolean(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});

export const environmentSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  name: z.string(),
  branch: z.string(),
  status: environmentStatusSchema,
  currentDeploymentId: idSchema.nullable(),
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
});

export const envVarSchema = z.object({
  id: idSchema,
  key: z.string(),
  /** null for a secret: its value never leaves the server. */
  value: z.string().nullable(),
  isSecret: z.boolean(),
});

export const deploymentStepSchema = z.object({
  id: idSchema,
  name: deploymentStepNameSchema,
  status: deploymentStepStatusSchema,
  startedAt: dateTimeSchema.nullable(),
  finishedAt: dateTimeSchema.nullable(),
});

export const deploymentSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  environmentId: idSchema,
  releaseId: idSchema.nullable(),
  commitSha: z.string(),
  commitMessage: z.string().nullable(),
  commitAuthor: z.string().nullable(),
  commitAt: dateTimeSchema.nullable(),
  branch: z.string(),
  prNumber: z.number().int().nullable(),
  trigger: deploymentTriggerSchema,
  status: deploymentStatusSchema,
  url: z.string().nullable(),
  errorMessage: z.string().nullable(),
  rollbackOfId: idSchema.nullable(),
  rollbackReason: z.string().nullable(),
  startedAt: dateTimeSchema.nullable(),
  finishedAt: dateTimeSchema.nullable(),
  createdAt: dateTimeSchema,
});

export const cronJobSchema = z.object({
  id: idSchema,
  environmentId: idSchema,
  schedule: z.string(),
  target: z.string(),
  enabled: z.boolean(),
  lastRunAt: dateTimeSchema.nullable(),
  lastStatus: cronRunStatusSchema.nullable(),
});

export const cronRunSchema = z.object({
  id: bigIdSchema,
  cronJobId: idSchema,
  status: cronRunStatusSchema,
  startedAt: dateTimeSchema,
  finishedAt: dateTimeSchema.nullable(),
  output: z.string().nullable(),
});

export const domainSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  environmentId: idSchema.nullable(),
  hostname: z.string(),
  redirectTo: z.string().nullable(),
  sslStatus: domainSslStatusSchema,
  verifyToken: z.string().nullable(),
  verifiedAt: dateTimeSchema.nullable(),
});

export const releaseSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  version: z.string(),
  title: z.string().nullable(),
  tag: z.string().nullable(),
  notes: z.string().nullable(),
  changelog: z.string().nullable(),
  status: releaseStatusSchema,
  publishedAt: dateTimeSchema.nullable(),
  createdAt: dateTimeSchema,
});

export const checklistItemSchema = z.object({
  id: idSchema,
  releaseId: idSchema,
  title: z.string(),
  checked: z.boolean(),
  position: z.number().int(),
});

export const incidentEventSchema = z.object({
  id: idSchema,
  incidentId: idSchema,
  type: incidentEventTypeSchema,
  message: z.string(),
  createdById: idSchema,
  createdAt: dateTimeSchema,
});

export const incidentSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  environmentId: idSchema,
  deploymentId: idSchema,
  releaseId: idSchema.nullable(),
  title: z.string(),
  description: z.string().nullable(),
  severity: incidentSeveritySchema,
  status: incidentStatusSchema,
  startedAt: dateTimeSchema,
  resolvedAt: dateTimeSchema.nullable(),
});

export const postmortemSchema = z.object({
  id: idSchema,
  incidentId: idSchema,
  rootCause: z.string().nullable(),
  lessons: z.string().nullable(),
  actionItems: z.string().nullable(),
  resolution: z.string().nullable(),
});

export const auditLogSchema = z.object({
  id: bigIdSchema,
  ownerId: idSchema.nullable(),
  actorId: idSchema.nullable(),
  isAdmin: z.boolean(),
  action: z.string(),
  resourceType: z.string(),
  resourceId: bigIdSchema.nullable(),
  before: z.unknown(),
  after: z.unknown(),
  ip: z.string().nullable(),
  ts: dateTimeSchema,
});

export const notificationChannelSchema = z.object({
  id: idSchema,
  channel: channelTypeSchema,
  target: z.string(),
  events: z.array(notificationEventSchema),
});

export const apiTokenSchema = z.object({
  id: idSchema,
  name: z.string(),
  lastUsedAt: dateTimeSchema.nullable(),
  createdAt: dateTimeSchema,
});

export const announcementSchema = z.object({
  id: idSchema,
  message: z.string(),
  type: announcementTypeSchema,
  startsAt: dateTimeSchema,
  endsAt: dateTimeSchema.nullable(),
});

export const abuseReportSchema = z.object({
  id: idSchema,
  projectId: idSchema,
  reporterEmail: z.email(),
  reason: z.string(),
  details: z.string().nullable(),
  status: abuseReportStatusSchema,
  note: z.string().nullable(),
  resolvedById: idSchema.nullable(),
  resolvedAt: dateTimeSchema.nullable(),
  createdAt: dateTimeSchema,
});

export const requestStatSchema = z.object({
  id: bigIdSchema,
  projectId: idSchema,
  hour: dateTimeSchema,
  requests: z.number().int(),
  s2xx: z.number().int(),
  s4xx: z.number().int(),
  s5xx: z.number().int(),
  bytes: bigIdSchema,
  p95Ms: z.number().int(),
});

export const usageSchema = z.object({
  buildMinutes: z.number(),
  bandwidthBytes: bigIdSchema,
  cpuSeconds: bigIdSchema,
  memoryMbAvg: z.number(),
  storageBytes: bigIdSchema,
  deployments: z.number().int(),
});

export const doraSchema = z.object({
  /** Live production deployments per day. */
  deploymentFrequency: z.number(),
  leadTimeSeconds: z.number().nullable(),
  /** Percent, 0 to 100. */
  changeFailureRate: z.number(),
  mttrSeconds: z.number().nullable(),
});

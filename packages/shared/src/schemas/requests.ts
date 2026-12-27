import { z } from 'zod';
import {
  abuseReportStatusSchema,
  adminAreaSchema,
  announcementTypeSchema,
  channelTypeSchema,
  deploymentStatusSchema,
  deploymentTriggerSchema,
  incidentSeveritySchema,
  incidentStatusSchema,
  notificationEventSchema,
  platformRoleSchema,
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

const repoFullName = z
  .string()
  .max(200)
  .regex(/^[\w.-]+\/[\w.-]+$/, 'Use owner/name');
export const githubBranchesQuerySchema = z.object({ repo: repoFullName });
export const githubBuildQuerySchema = z.object({
  repo: repoFullName,
  branch: branchName,
  /** The folder of the site inside the repository. */
  root: z
    .string()
    .max(255)
    .regex(/^(?!.*\.\.)[\w./@-]*$/, 'Use a folder in the repository')
    .default(''),
});

export const createProjectSchema = z.object({
  name: text(100),
  repoFullName,
  defaultBranch: branchName.default('main'),
  ...buildSettings,
  envVars: z.array(envVarInputSchema).max(100).default([]),
});
/** The part of the site's address a user picks. No "--": it separates an environment's name. */
export const subdomainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(50)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use letters, numbers and single hyphens')
  .refine(
    (name) => !['www', 'api', 'admin', 'app', 'mail', 'login'].includes(name),
    'This name is reserved',
  );

export const updateProjectSchema = z.object({
  name: text(100).optional(),
  slug: subdomainSchema.optional(),
  defaultBranch: branchName.optional(),
  ...buildSettings,
});
// The name column is VARCHAR(50); the name also becomes part of the site's host name.
export const createEnvironmentSchema = z.object({ name: text(50), branch: branchName });
export const updateEnvironmentSchema = z.object({ branch: branchName });
export const saveEnvSchema = z.object({
  variables: z
    .array(envVarInputSchema)
    .max(100)
    .refine(
      (variables) => new Set(variables.map((v) => v.key)).size === variables.length,
      'Each variable key may appear only once',
    ),
});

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

// The API checks the hostname itself (T50) so it can say what is wrong.
export const createDomainSchema = z.object({
  hostname: z.string().max(300),
  environmentId: idSchema,
});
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
const adminAreas = z
  .array(adminAreaSchema)
  .max(5)
  .transform((areas) => [...new Set(areas)]);
// Admin sign-in is separate from the user login: its own email and password.
const adminEmail = z.string().trim().toLowerCase().pipe(z.email().max(255));
export const adminPasswordSchema = z
  .string()
  .min(12, 'Use at least 12 characters')
  .max(128, 'Use at most 128 characters');
export const adminLoginSchema = z.object({
  email: adminEmail,
  password: z.string().min(1).max(128),
});
export const changeAdminPasswordSchema = z
  .object({ currentPassword: z.string().min(1).max(128), newPassword: adminPasswordSchema })
  .refine((body) => body.currentPassword !== body.newPassword, {
    message: 'Choose a password you have not used here',
    path: ['newPassword'],
  });
/** T43: a sub-admin is a separate admin account, not a promoted user. */
export const createSubAdminSchema = z.object({
  name: text(100),
  email: adminEmail,
  password: adminPasswordSchema,
  permissions: adminAreas,
});
export const updateSubAdminSchema = z
  .object({ permissions: adminAreas.optional(), password: adminPasswordSchema.optional() })
  .refine((body) => body.permissions !== undefined || body.password !== undefined, {
    message: 'Nothing to update',
  });
// T45: every limit is a positive number.
const positiveInt = z.number().int().positive().max(2_147_483_647);
export const createPlanSchema = z.object({
  name: text(50),
  maxProjects: positiveInt,
  buildMinutes: positiveInt,
  bandwidthGb: positiveInt,
  memoryMb: positiveInt,
  cpu: z.number().positive().max(99.99),
});
export const updatePlanSchema = createPlanSchema.partial();
export const changeUserPlanSchema = z.object({ planId: idSchema });
export const createAnnouncementSchema = z.object({
  message: text(2000),
  type: announcementTypeSchema,
  startsAt: dateTimeSchema,
  endsAt: dateTimeSchema.optional(),
});
/** T57: resolve or dismiss an abuse report, with an optional note. */
export const reportNoteSchema = z.object({ note: setting(2000) });
export const reportDecisionSchema = z.object({
  status: abuseReportStatusSchema.exclude(['PENDING']),
  note: setting(2000),
});

export const deploymentListQuerySchema = paginationQuerySchema.extend({
  environment: queryId.optional(),
  status: deploymentStatusSchema.optional(),
  branch: z.string().optional(),
  /** T59: e.g. PR for preview deployments. */
  trigger: deploymentTriggerSchema.optional(),
});
/** T60: runtime log lines of one deployment, newest first. */
export const runtimeLogQuerySchema = z.object({
  since: dateTimeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(200),
  search: z.string().trim().max(200).optional(),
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
// Admin lists: search, filters, a sort field from a fixed list, and the order.
export const sortOrderSchema = z.enum(['asc', 'desc']);
const adminList = <const T extends readonly [string, ...string[]]>(sortFields: T) =>
  paginationQuerySchema.extend({
    search: z.string().trim().max(100).optional(),
    sort: z.enum(sortFields).default(sortFields[0]),
    order: sortOrderSchema.default('desc'),
  });
export const adminUserListQuerySchema = adminList([
  'createdAt',
  'name',
  'email',
  'role',
  'status',
  'plan',
]).extend({
  status: userStatusSchema.optional(),
  role: platformRoleSchema.optional(),
  plan: queryId.optional(),
});
export const adminProjectListQuerySchema = adminList([
  'createdAt',
  'name',
  'repo',
  'owner',
  'status',
]).extend({ status: z.enum(['ACTIVE', 'SUSPENDED']).optional() });
/** The admin dashboard covers the last 7, 30 or 90 days. */
export const adminDashboardQuerySchema = z.object({
  days: z.enum(['7', '30', '90']).default('30').transform(Number),
});
/** All deployments of every user, newest first; `user` is the project owner. */
export const adminDeploymentListQuerySchema = adminList([
  'createdAt',
  'status',
  'project',
  'owner',
  'branch',
]).extend({
  user: queryId.optional(),
  project: queryId.optional(),
  status: deploymentStatusSchema.optional(),
  trigger: deploymentTriggerSchema.optional(),
});
export const adminSubAdminListQuerySchema = adminList([
  'createdAt',
  'name',
  'email',
  'lastLoginAt',
]).extend({ area: adminAreaSchema.optional() });
export const adminPlanListQuerySchema = adminList([
  'createdAt',
  'name',
  'maxProjects',
  'buildMinutes',
  'bandwidthGb',
  'memoryMb',
  'cpu',
  'users',
]);
export const reportListQuerySchema = adminList([
  'createdAt',
  'status',
  'reason',
  'project',
  'reporter',
]).extend({ status: abuseReportStatusSchema.optional() });
export const adminAuditListQuerySchema = adminList([
  'ts',
  'action',
  'resourceType',
  'actor',
]).extend({
  project: queryId.optional(),
  action: z.string().max(100).optional(),
  resourceType: z.string().max(100).optional(),
  actor: queryId.optional(),
  isAdmin: z.enum(['true', 'false']).optional(),
  from: dateTimeSchema.optional(),
  to: dateTimeSchema.optional(),
});
export const auditQuerySchema = paginationQuerySchema.extend({
  project: queryId.optional(),
  action: z.string().max(100).optional(),
  from: dateTimeSchema.optional(),
  to: dateTimeSchema.optional(),
});
export const rangeQuerySchema = z.object({ range: z.enum(['24h', '7d', '30d']).default('7d') });
export const compareQuerySchema = z.object({ a: queryId, b: queryId });

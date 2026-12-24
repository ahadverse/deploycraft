import { z } from 'zod';

// Same values as backend/prisma/schema/enums.prisma; a backend test checks this.
export const platformRoleSchema = z.enum(['USER', 'SUPER_ADMIN', 'SUB_ADMIN']);
export const userStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);
export const projectStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);
export const environmentStatusSchema = z.enum(['IDLE', 'HEALTHY', 'DEGRADED', 'DOWN']);
export const deploymentStatusSchema = z.enum([
  'PENDING',
  'BUILDING',
  'SUCCESS',
  'FAILED',
  'CANCELLED',
  'ROLLED_BACK',
]);
export const deploymentTriggerSchema = z.enum([
  'PUSH',
  'MANUAL',
  'ENV_CHANGE',
  'CRON',
  'ROLLBACK',
  'REDEPLOY',
  'PR',
]);
export const deploymentStepNameSchema = z.enum([
  'CLONE',
  'INSTALL',
  'BUILD',
  'PUSH',
  'START',
  'HEALTH_CHECK',
  'TRAFFIC_SWITCH',
  'CLEANUP',
]);
export const deploymentStepStatusSchema = z.enum([
  'PENDING',
  'RUNNING',
  'SUCCESS',
  'FAILED',
  'SKIPPED',
]);
export const domainSslStatusSchema = z.enum(['PENDING', 'VERIFIED', 'ACTIVE', 'FAILED']);
export const releaseStatusSchema = z.enum(['PLANNED', 'IN_PROGRESS', 'RELEASED', 'ROLLED_BACK']);
export const incidentSeveritySchema = z.enum(['SEV1', 'SEV2', 'SEV3', 'SEV4']);
export const incidentStatusSchema = z.enum([
  'OPEN',
  'INVESTIGATING',
  'MITIGATED',
  'RESOLVED',
  'CLOSED',
]);
export const incidentEventTypeSchema = z.enum([
  'CREATED',
  'UPDATE',
  'STATUS_CHANGE',
  'COMMENT',
  'DEPLOYMENT_LINKED',
  'RESOLVED',
]);
export const channelTypeSchema = z.enum(['SLACK', 'DISCORD', 'EMAIL', 'WEBHOOK']);
export const notificationEventSchema = z.enum(['DEPLOY_FAILED', 'INCIDENT', 'CRON_FAILED']);
export const announcementTypeSchema = z.enum(['INFO', 'WARNING', 'MAINTENANCE']);
export const abuseReportStatusSchema = z.enum(['PENDING', 'RESOLVED', 'DISMISSED']);
export const cronRunStatusSchema = z.enum(['RUNNING', 'SUCCESS', 'FAILED']);
export const auditActionSchema = z.enum([
  'CREATE',
  'UPDATE',
  'DELETE',
  'LOGIN',
  'LOGOUT',
  'SUSPEND',
  'RESUME',
  'PUBLISH',
  'ROLLBACK',
]);
/** T43: admin areas a sub-admin can be given. */
export const adminAreaSchema = z.enum(['users', 'projects', 'plans', 'reports', 'system']);

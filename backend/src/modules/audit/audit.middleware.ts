import type { Request, RequestHandler } from 'express';
import { logger } from '@/core/logger';
import { AuditService } from './audit.service';

type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE';

const actionByMethod: Partial<Record<string, AuditAction>> = {
  POST: 'CREATE',
  PUT: 'UPDATE',
  PATCH: 'UPDATE',
  DELETE: 'DELETE',
};

const sensitiveField = /password|secret|token|authorization|credential|private.?key|api.?key/i;
const resourceTypes = new Set([
  'projects',
  'environments',
  'env-vars',
  'deployments',
  'releases',
  'incidents',
  'domains',
  'crons',
  'users',
  'auth',
]);

function routePath(req: Request): string {
  return `${req.baseUrl}${req.path}`;
}

function positiveId(value: string | string[] | undefined): number | undefined {
  const id = Number(Array.isArray(value) ? value[0] : value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

function sanitize(value: unknown, redactAllValues: boolean): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitize(item, redactAllValues));
  }
  if (value === null || typeof value !== 'object') return value;

  const record = value as Record<string, unknown>;
  const isSecret = record.isSecret === true;
  return Object.fromEntries(
    Object.entries(record).map(([key, item]) => [
      key,
      (sensitiveField.test(key) && key !== 'isSecret') ||
      (key === 'value' && (redactAllValues || isSecret))
        ? '[REDACTED]'
        : sanitize(item, redactAllValues),
    ]),
  );
}

function resourceTypeFor(path: string): string {
  const segments = path.split('/').filter((segment) => !segment.startsWith(':'));
  const resource = segments.findLast((segment) => resourceTypes.has(segment));
  return resource === 'env-vars' ? 'environment_variable' : (resource ?? 'api_resource');
}

function projectIdFrom(req: Request, path: string): number | undefined {
  const explicit = positiveId(req.params.projectId);
  if (explicit) return explicit;
  if (/\/projects\/\d+(?:\/|$)/.test(path)) return positiveId(req.params.id);
  return undefined;
}

export const auditMiddleware: RequestHandler = (req, res, next) => {
  const action = actionByMethod[req.method];
  if (!action) {
    next();
    return;
  }

  res.once('finish', () => {
    const user = req.user;
    if (!user || res.statusCode < 200 || res.statusCode >= 300) return;

    const path = routePath(req);
    const resourceType = resourceTypeFor(path);
    const resourceId =
      positiveId(req.params.id) ??
      positiveId(req.params.environmentId) ??
      positiveId(req.params.releaseId) ??
      positiveId(req.params.deploymentId);
    const pathHasEnvVars = path.includes('env-vars');
    const body = sanitize(req.body, pathHasEnvVars);

    void AuditService.createAuditLog({
      actorId: user.userId,
      ownerId: user.userId,
      projectId: projectIdFrom(req, path),
      isAdmin: user.role !== 'USER',
      action,
      resourceType,
      resourceId,
      before: undefined,
      after: {
        statusCode: res.statusCode,
        ...(body === undefined ? {} : { request: body }),
      },
      ip: req.ip,
    }).catch((error: unknown) => {
      logger.error({ err: error, action, resourceType }, 'Could not persist audit log');
    });
  });

  next();
};

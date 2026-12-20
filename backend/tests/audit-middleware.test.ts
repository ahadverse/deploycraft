import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditMiddleware } from '@/modules/audit/audit.middleware';

const audit = vi.hoisted(() => ({
  createAuditLog: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/modules/audit/audit.service', () => ({
  AuditService: audit,
}));

afterEach(() => {
  vi.clearAllMocks();
});

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { userId: 7, role: 'USER' };
    next();
  });
  app.use(auditMiddleware);
  app.post('/projects/:id/environments', (_req, res) => res.status(201).json({ success: true }));
  app.post('/projects/:id/errors', (_req, res) => res.status(422).end());
  app.patch('/environments/:id/env-vars', (_req, res) => res.json({ success: true }));
  app.get('/projects/:id', (_req, res) => res.json({ success: true }));
  app.delete('/environments/:id', (_req, res) => res.status(204).end());
  return app;
}

describe('audit middleware', () => {
  it('records successful create, update and delete actions with resource context', async () => {
    const app = createTestApp();

    await request(app).post('/projects/12/environments').send({ name: 'staging' }).expect(201);
    await request(app)
      .patch('/environments/9/env-vars')
      .send({ variables: [{ key: 'API_TOKEN', value: 'do-not-log', isSecret: true }] })
      .expect(200);
    await request(app).delete('/environments/9').expect(204);
    await request(app).post('/projects/12/errors').expect(422);
    await request(app).get('/projects/12').expect(200);

    expect(audit.createAuditLog).toHaveBeenCalledTimes(3);
    expect(audit.createAuditLog).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        actorId: 7,
        ownerId: 7,
        projectId: 12,
        action: 'CREATE',
        resourceType: 'environments',
      }),
    );
    expect(audit.createAuditLog).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        action: 'UPDATE',
        resourceType: 'environment_variable',
        resourceId: 9,
        after: {
          statusCode: 200,
          request: {
            variables: [{ key: 'API_TOKEN', value: '[REDACTED]', isSecret: true }],
          },
        },
      }),
    );
    expect(audit.createAuditLog).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ action: 'DELETE', resourceType: 'environments', resourceId: 9 }),
    );
  });
});

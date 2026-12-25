import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';

const db = vi.hoisted(() => ({
  project: { findUnique: vi.fn() },
  environment: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  deployment: { count: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const OWNER = 7;
const app = createApp();
const as = async (userId: number) => `token=${await jwtUtils.sign({ userId, role: 'USER' })}`;
const env = {
  id: 4,
  projectId: 3,
  name: 'staging',
  branch: 'develop',
  status: 'IDLE',
  currentDeploymentId: null,
  project: { userId: OWNER },
};

beforeEach(() => {
  vi.resetAllMocks();
  db.project.findUnique.mockResolvedValue({ id: 3, userId: OWNER });
});

describe('managing environments', () => {
  it('creates an environment', async () => {
    db.environment.findUnique.mockResolvedValue(null);
    db.environment.create.mockResolvedValue({ id: 5, name: 'qa', branch: 'qa' });
    await request(app)
      .post('/api/v1/projects/3/environments')
      .set('Cookie', await as(OWNER))
      .send({ name: 'qa', branch: 'qa' })
      .expect(201);
    expect(db.environment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { projectId: 3, name: 'qa', branch: 'qa' } }),
    );
  });

  it('says which name is taken', async () => {
    db.environment.findUnique.mockResolvedValue({ id: 4 });
    const res = await request(app)
      .post('/api/v1/projects/3/environments')
      .set('Cookie', await as(OWNER))
      .send({ name: 'staging', branch: 'develop' })
      .expect(409);
    expect((res.body as { error: { message: string } }).error.message).toContain('"staging"');
    expect(db.environment.create).not.toHaveBeenCalled();
  });

  it('changes the branch', async () => {
    db.environment.findUnique.mockResolvedValue(env);
    db.environment.update.mockResolvedValue({ ...env, branch: 'main' });
    await request(app)
      .patch('/api/v1/environments/4')
      .set('Cookie', await as(OWNER))
      .send({ branch: 'main' })
      .expect(200);
    expect(db.environment.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 4 }, data: { branch: 'main' } }),
    );
  });

  it('deletes an environment with no build running', async () => {
    db.environment.findUnique.mockResolvedValue(env);
    db.deployment.count.mockResolvedValue(0);
    await request(app)
      .delete('/api/v1/environments/4')
      .set('Cookie', await as(OWNER))
      .expect(204);
    expect(db.environment.delete).toHaveBeenCalledWith({ where: { id: 4 } });
  });

  it('refuses to delete while a build runs', async () => {
    db.environment.findUnique.mockResolvedValue(env);
    db.deployment.count.mockResolvedValue(1);
    await request(app)
      .delete('/api/v1/environments/4')
      .set('Cookie', await as(OWNER))
      .expect(409);
    expect(db.environment.delete).not.toHaveBeenCalled();
  });

  it('hides another user’s environment', async () => {
    db.environment.findUnique.mockResolvedValue(env);
    await request(app)
      .delete('/api/v1/environments/4')
      .set('Cookie', await as(99))
      .expect(404);
    expect(db.environment.delete).not.toHaveBeenCalled();
  });
});

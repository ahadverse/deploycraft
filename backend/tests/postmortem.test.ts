import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';

const db = vi.hoisted(() => ({
  incident: { findUnique: vi.fn() },
  postmortem: { findUnique: vi.fn(), upsert: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const OWNER = 7;
const app = createApp();
const as = async (userId: number) => `token=${await jwtUtils.sign({ userId, role: 'USER' })}`;

beforeEach(() => {
  vi.resetAllMocks();
  db.incident.findUnique.mockResolvedValue({
    id: 9,
    projectId: 3,
    status: 'RESOLVED',
    project: { userId: OWNER },
  });
});

describe('post-mortem (T62)', () => {
  it('is null until written', async () => {
    db.postmortem.findUnique.mockResolvedValue(null);
    const res = await request(app)
      .get('/api/v1/incidents/9/postmortem')
      .set('Cookie', await as(OWNER))
      .expect(200);
    expect((res.body as { data: unknown }).data).toBeNull();
  });

  it('creates or updates the one post-mortem of the incident', async () => {
    db.postmortem.upsert.mockResolvedValue({ id: 1, incidentId: 9, rootCause: 'Bad config' });
    await request(app)
      .put('/api/v1/incidents/9/postmortem')
      .set('Cookie', await as(OWNER))
      .send({ rootCause: 'Bad config', lessons: null })
      .expect(200);
    expect(db.postmortem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { incidentId: 9 },
        create: { incidentId: 9, createdById: OWNER, rootCause: 'Bad config', lessons: null },
        update: { rootCause: 'Bad config', lessons: null },
      }),
    );
  });

  it('hides it from another user', async () => {
    await request(app)
      .put('/api/v1/incidents/9/postmortem')
      .set('Cookie', await as(99))
      .send({ rootCause: 'x' })
      .expect(404);
    expect(db.postmortem.upsert).not.toHaveBeenCalled();
  });
});

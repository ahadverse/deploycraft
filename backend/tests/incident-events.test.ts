import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';

const db = vi.hoisted(() => ({
  incident: { findUnique: vi.fn() },
  incidentEvent: { findMany: vi.fn(), create: vi.fn() },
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
    status: 'OPEN',
    project: { userId: OWNER },
  });
});

describe('incident timeline (T33)', () => {
  it('lists the events oldest first', async () => {
    db.incidentEvent.findMany.mockResolvedValue([{ id: 1, type: 'CREATED' }]);
    const res = await request(app)
      .get('/api/v1/incidents/9/events')
      .set('Cookie', await as(OWNER))
      .expect(200);
    expect((res.body as { data: unknown }).data).toEqual([{ id: 1, type: 'CREATED' }]);
    expect(db.incidentEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { incidentId: 9 },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    );
  });

  it('adds a comment event', async () => {
    db.incidentEvent.create.mockResolvedValue({ id: 2, type: 'COMMENT' });
    await request(app)
      .post('/api/v1/incidents/9/events')
      .set('Cookie', await as(OWNER))
      .send({ message: 'Looking into it' })
      .expect(201);
    expect(db.incidentEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { incidentId: 9, createdById: OWNER, type: 'COMMENT', message: 'Looking into it' },
      }),
    );
  });

  it('refuses an empty comment and another user’s incident', async () => {
    await request(app)
      .post('/api/v1/incidents/9/events')
      .set('Cookie', await as(OWNER))
      .send({ message: '  ' })
      .expect(400);
    await request(app)
      .get('/api/v1/incidents/9/events')
      .set('Cookie', await as(OWNER + 1))
      .expect(404);
    expect(db.incidentEvent.create).not.toHaveBeenCalled();
  });
});

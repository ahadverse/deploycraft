import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReleaseTrace } from '@deploycraft/shared';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';

const db = vi.hoisted(() => ({ release: { findUnique: vi.fn() } }));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const OWNER = 7;
const app = createApp();
const as = async (userId: number) => `token=${await jwtUtils.sign({ userId, role: 'USER' })}`;
const at = (iso: string) => new Date(iso);

beforeEach(() => {
  vi.resetAllMocks();
  db.release.findUnique.mockResolvedValue({
    id: 4,
    projectId: 3,
    version: '1.2.0',
    title: null,
    status: 'PUBLISHED',
    publishedAt: at('2026-12-20T10:00:00Z'),
    createdAt: at('2026-12-19T10:00:00Z'),
    project: { userId: OWNER, name: 'web' },
    deployments: [
      {
        id: 11,
        commitSha: 'abc1234',
        commitMessage: 'Fix',
        branch: 'main',
        trigger: 'PUSH',
        status: 'SUCCESS',
        url: 'https://web.apps.test',
        createdAt: at('2026-12-20T09:00:00Z'),
        finishedAt: null,
        environment: { name: 'production', domains: [{ hostname: 'web.example.com' }] },
        incidents: [
          {
            id: 21,
            title: 'Errors up',
            severity: 'HIGH',
            status: 'OPEN',
            startedAt: at('2026-12-20T11:00:00Z'),
            resolvedAt: null,
          },
        ],
      },
    ],
  });
});

describe('release trace (T61)', () => {
  it('returns the release, its deployments and their incidents', async () => {
    const res = await request(app)
      .get('/api/v1/releases/4/trace')
      .set('Cookie', await as(OWNER))
      .expect(200);
    const data = (res.body as { data: ReleaseTrace }).data;
    expect(data.projectName).toBe('web');
    expect(data.deployments[0]).toMatchObject({
      id: 11,
      environmentName: 'production',
      url: 'https://web.example.com',
      createdAt: '2026-12-20T09:00:00.000Z',
      incidents: [{ id: 21, startedAt: '2026-12-20T11:00:00.000Z', resolvedAt: null }],
    });
  });

  it('hides it from another user', async () => {
    await request(app)
      .get('/api/v1/releases/4/trace')
      .set('Cookie', await as(99))
      .expect(404);
  });
});

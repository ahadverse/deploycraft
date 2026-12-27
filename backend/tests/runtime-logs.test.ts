import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeLogLine } from '@deploycraft/shared';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';

const db = vi.hoisted(() => ({ deployment: { findUnique: vi.fn() } }));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const OWNER = 7;
const app = createApp();
const as = async (userId: number) => `token=${await jwtUtils.sign({ userId, role: 'USER' })}`;
const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  db.deployment.findUnique.mockResolvedValue({
    id: 5,
    imageRef: null,
    project: { userId: OWNER, name: 'web' },
    environment: { name: 'production', currentDeploymentId: 5 },
    steps: [],
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('runtime logs (T60)', () => {
  it('reads the lines of one deployment from Loki, newest first', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            result: [
              {
                values: [['1766656800000000000', 'deployment_id=5 project_id=3 listening on 3000']],
              },
              { values: [['1766656860000000000', 'deployment_id=5 project_id=3 GET / 200']] },
            ],
          },
        }),
      ),
    );
    const res = await request(app)
      .get('/api/v1/deployments/5/runtime-logs?limit=50&search=GET')
      .set('Cookie', await as(OWNER))
      .expect(200);
    expect((res.body as { data: RuntimeLogLine[] }).data.map((l) => l.line)).toEqual([
      'GET / 200',
      'listening on 3000',
    ]);
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe('/loki/api/v1/query_range');
    expect(url.searchParams.get('query')).toBe(
      '{service="deploycraft-app"} |= "deployment_id=5 " |= "GET"',
    );
    expect(url.searchParams.get('limit')).toBe('50');
  });

  it('says so when Loki cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    const res = await request(app)
      .get('/api/v1/deployments/5/runtime-logs')
      .set('Cookie', await as(OWNER))
      .expect(503);
    expect((res.body as { error: { code: string } }).error.code).toBe('LOGS_UNAVAILABLE');
  });

  it('hides it from another user before asking Loki', async () => {
    await request(app)
      .get('/api/v1/deployments/5/runtime-logs')
      .set('Cookie', await as(99))
      .expect(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

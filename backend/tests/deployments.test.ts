import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { AppError } from '@/core/errors/app-error';
import { jwtUtils } from '@/core/jwt';

const db = vi.hoisted(() => ({
  project: { findUnique: vi.fn() },
  environment: { findFirst: vi.fn() },
  deployment: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const github = vi.hoisted(() => ({ getCommit: vi.fn() }));
vi.mock('@/core/github/app', () => github);

const queue = vi.hoisted(() => ({ enqueueBuild: vi.fn(), stopBuild: vi.fn() }));
vi.mock('@/core/queue', () => ({ ...queue, enqueueGithubEvent: vi.fn(), closeQueues: vi.fn() }));

const OWNER = 7;
const app = createApp();
const as = async (userId: number) => `token=${await jwtUtils.sign({ userId, role: 'USER' })}`;

const project = {
  userId: OWNER,
  status: 'ACTIVE',
  repoFullName: 'octo/site',
  user: { status: 'ACTIVE' },
};
const commit = {
  sha: 'c'.repeat(40),
  message: 'fix: header',
  author: 'Octo',
  committedAt: new Date('2026-12-01T10:00:00Z'),
};

beforeEach(() => {
  vi.resetAllMocks();
  db.project.findUnique.mockResolvedValue(project);
  db.environment.findFirst.mockResolvedValue({ branch: 'main' });
  db.deployment.create.mockResolvedValue({ id: 31, status: 'PENDING' });
  github.getCommit.mockResolvedValue(commit);
});

describe('deployment history (T14)', () => {
  it('lists one page of the project, filtered', async () => {
    db.deployment.findMany.mockResolvedValue([{ id: 31 }]);
    db.deployment.count.mockResolvedValue(11);

    const res = await request(app)
      .get('/api/v1/projects/3/deployments?environment=5&status=FAILED&branch=main&page=2&limit=10')
      .set('Cookie', await as(OWNER))
      .expect(200);

    expect(res.body).toMatchObject({
      data: [{ id: 31 }],
      meta: { page: 2, limit: 10, total: 11, totalPages: 2 },
    });
    expect(db.deployment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { projectId: 3, environmentId: 5, status: 'FAILED', branch: 'main' },
        skip: 10,
        take: 10,
      }),
    );
  });

  it('refuses a bad filter or id', async () => {
    const cookie = await as(OWNER);
    for (const path of ['/projects/3/deployments?status=DONE', '/deployments/99999999999']) {
      await request(app).get(`/api/v1${path}`).set('Cookie', cookie).expect(400);
    }
    expect(db.deployment.findMany).not.toHaveBeenCalled();
  });

  it('returns one deployment with its steps', async () => {
    db.deployment.findUnique.mockResolvedValue({
      id: 31,
      steps: [{ name: 'CLONE', status: 'SUCCESS' }],
      project: { userId: OWNER },
    });

    const res = await request(app)
      .get('/api/v1/deployments/31')
      .set('Cookie', await as(OWNER))
      .expect(200);

    expect((res.body as { data: unknown }).data).toEqual({
      id: 31,
      steps: [{ name: 'CLONE', status: 'SUCCESS' }],
    });
  });

  it('needs a login, and hides other users’ deployments', async () => {
    await request(app).get('/api/v1/deployments/31').expect(401);

    db.deployment.findUnique.mockResolvedValue({ id: 31, project: { userId: OWNER } });
    const stranger = await as(8);
    await request(app).get('/api/v1/deployments/31').set('Cookie', stranger).expect(404);
    await request(app).get('/api/v1/projects/3/deployments').set('Cookie', stranger).expect(404);
    await request(app)
      .post('/api/v1/projects/3/deployments')
      .set('Cookie', stranger)
      .send({ environmentId: 5 })
      .expect(404);
    expect(db.deployment.create).not.toHaveBeenCalled();
  });
});

describe('manual deploy (T14)', () => {
  const deploy = async (body: object) =>
    request(app)
      .post('/api/v1/projects/3/deployments')
      .set('Cookie', await as(OWNER))
      .send(body);

  it('records the head of the environment’s branch and queues its build', async () => {
    const res = await deploy({ environmentId: 5 });

    expect(res.status).toBe(201);
    expect((res.body as { data: unknown }).data).toMatchObject({ id: 31, status: 'PENDING' });
    expect(db.environment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5, projectId: 3 } }),
    );
    expect(github.getCommit).toHaveBeenCalledWith('octo/site', 'main');
    expect(db.deployment.create.mock.calls[0]![0]).toMatchObject({
      data: {
        projectId: 3,
        environmentId: 5,
        branch: 'main',
        commitSha: commit.sha,
        commitAt: commit.committedAt,
        trigger: 'MANUAL',
        triggeredById: OWNER,
      },
    });
    expect(queue.enqueueBuild).toHaveBeenCalledWith(31);
  });

  it('takes a commit, and stores its full SHA', async () => {
    await deploy({ environmentId: 5, commitSha: 'ccccccc' });
    expect(github.getCommit).toHaveBeenCalledWith('octo/site', 'ccccccc');
    expect(db.deployment.create.mock.calls[0]![0]).toMatchObject({
      data: { commitSha: commit.sha },
    });
  });

  it('refuses what cannot be deployed', async () => {
    expect((await deploy({ environmentId: 'x' })).status).toBe(400);
    expect((await deploy({ environmentId: 5, commitSha: '../main' })).status).toBe(400);

    db.environment.findFirst.mockResolvedValueOnce(null);
    expect((await deploy({ environmentId: 99 })).status).toBe(404);

    github.getCommit.mockResolvedValueOnce(null);
    expect((await deploy({ environmentId: 5 })).status).toBe(400);

    db.project.findUnique.mockResolvedValue({ ...project, status: 'SUSPENDED' });
    expect((await deploy({ environmentId: 5 })).status).toBe(403);
    db.project.findUnique.mockResolvedValue({ ...project, user: { status: 'SUSPENDED' } });
    expect((await deploy({ environmentId: 5 })).status).toBe(403);

    expect(db.deployment.create).not.toHaveBeenCalled();
  });

  it('marks the deployment failed when the build cannot be queued', async () => {
    queue.enqueueBuild.mockRejectedValue(
      new AppError(503, 'QUEUE_UNAVAILABLE', 'Job queue is not reachable'),
    );

    expect((await deploy({ environmentId: 5 })).status).toBe(503);
    expect(db.deployment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 31 },
        data: { status: 'FAILED', errorMessage: 'The build could not be queued' },
      }),
    );
  });
});

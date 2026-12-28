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
    db.deployment.findMany.mockResolvedValue([{ id: 31, environment: { domains: [] } }]);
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
      project: { userId: OWNER, name: 'Site' },
      environment: { name: 'production', currentDeploymentId: 31, domains: [] },
      imageRef: 'localhost:5000/project-3:31',
    });

    const res = await request(app)
      .get('/api/v1/deployments/31')
      .set('Cookie', await as(OWNER))
      .expect(200);

    expect((res.body as { data: unknown }).data).toEqual({
      id: 31,
      steps: [{ name: 'CLONE', status: 'SUCCESS' }],
      environment: { name: 'production', currentDeploymentId: 31 },
      projectName: 'Site',
      hasImage: true,
    });
  });

  it('gives the user’s own domain as the address, once there is something to visit', async () => {
    const cookie = await as(OWNER);
    const environment = {
      name: 'production',
      currentDeploymentId: 31,
      domains: [{ hostname: 'shop.example.com' }],
    };
    db.deployment.findMany.mockResolvedValue([
      { id: 32, url: null, environment },
      { id: 31, url: 'https://site.apps.test', environment },
    ]);
    db.deployment.count.mockResolvedValue(2);
    const list = await request(app).get('/api/v1/projects/3/deployments').set('Cookie', cookie);
    expect((list.body as { data: unknown }).data).toEqual([
      { id: 32, url: null },
      { id: 31, url: 'https://shop.example.com' },
    ]);

    db.deployment.findUnique.mockResolvedValue({
      id: 31,
      url: 'https://site.apps.test',
      project: { userId: OWNER, name: 'Site' },
      environment,
    });
    const one = await request(app).get('/api/v1/deployments/31').set('Cookie', cookie);
    expect(one.body).toMatchObject({ data: { url: 'https://shop.example.com' } });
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

describe('deployment actions (T32)', () => {
  const source = (over: Record<string, unknown> = {}) => ({
    id: 40,
    projectId: 3,
    environmentId: 5,
    branch: 'main',
    commitSha: commit.sha,
    commitMessage: 'fix: header',
    commitAuthor: 'Octo',
    commitAt: commit.committedAt,
    prNumber: null,
    status: 'SUCCESS',
    imageRef: 'localhost:5000/project-3:40',
    project,
    environment: { currentDeploymentId: 45 },
    ...over,
  });

  it('retries only a failed or cancelled deployment, with the same commit', async () => {
    const cookie = await as(OWNER);
    db.deployment.findUnique.mockResolvedValue(source({ status: 'SUCCESS' }));
    await request(app).post('/api/v1/deployments/40/retry').set('Cookie', cookie).expect(409);

    db.deployment.findUnique.mockResolvedValue(source({ status: 'FAILED' }));
    await request(app).post('/api/v1/deployments/40/retry').set('Cookie', cookie).expect(201);
    expect(db.deployment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          commitSha: commit.sha,
          environmentId: 5,
          trigger: 'MANUAL',
        }),
      }),
    );
    expect(queue.enqueueBuild).toHaveBeenCalledWith(31);
  });

  it('redeploys a finished deployment, not a running one', async () => {
    const cookie = await as(OWNER);
    db.deployment.findUnique.mockResolvedValue(source({ status: 'BUILDING' }));
    await request(app).post('/api/v1/deployments/40/redeploy').set('Cookie', cookie).expect(409);

    db.deployment.findUnique.mockResolvedValue(source());
    await request(app).post('/api/v1/deployments/40/redeploy').set('Cookie', cookie).expect(201);
    expect(db.deployment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ trigger: 'REDEPLOY' }) }),
    );
  });

  it('rolls back to an earlier image and names the replaced deployment', async () => {
    db.deployment.findUnique.mockResolvedValue(source());
    db.deployment.count.mockResolvedValue(0);

    await request(app)
      .post('/api/v1/deployments/40/rollback')
      .set('Cookie', await as(OWNER))
      .send({ reason: 'checkout broken' })
      .expect(201);

    expect(db.deployment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          trigger: 'ROLLBACK',
          imageRef: 'localhost:5000/project-3:40',
          rollbackOfId: 45,
          rollbackReason: 'checkout broken',
        }),
      }),
    );
  });

  it('refuses a rollback without a reason, to the live one, or while a build runs', async () => {
    const cookie = await as(OWNER);
    db.deployment.findUnique.mockResolvedValue(source());
    await request(app)
      .post('/api/v1/deployments/40/rollback')
      .set('Cookie', cookie)
      .send({})
      .expect(400);

    db.deployment.findUnique.mockResolvedValue(
      source({ environment: { currentDeploymentId: 40 } }),
    );
    await request(app)
      .post('/api/v1/deployments/40/rollback')
      .set('Cookie', cookie)
      .send({ reason: 'x' })
      .expect(409);

    db.deployment.findUnique.mockResolvedValue(source());
    db.deployment.count.mockResolvedValue(1);
    await request(app)
      .post('/api/v1/deployments/40/rollback')
      .set('Cookie', cookie)
      .send({ reason: 'x' })
      .expect(409);
    expect(db.deployment.create).not.toHaveBeenCalled();
  });

  it('hides another user’s deployment', async () => {
    db.deployment.findUnique.mockResolvedValue(source());
    await request(app)
      .post('/api/v1/deployments/40/redeploy')
      .set('Cookie', await as(OWNER + 1))
      .expect(404);
    expect(db.deployment.create).not.toHaveBeenCalled();
  });
});

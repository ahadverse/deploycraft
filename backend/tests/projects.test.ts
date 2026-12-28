import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';
import { decryptSecret } from '@/core/secrets';

const dirs = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'projects-test-'));
  fs.writeFileSync(path.join(root, 'key'), 'ef'.repeat(32));
  process.env.SECRETS_KEY_FILE = path.join(root, 'key');
  return { root };
});

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  project: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  deployment: { findMany: vi.fn() },
  environment: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const github = vi.hoisted(() => ({
  getAppInstallUrl: vi.fn(),
  getRepository: vi.fn(),
  getUserInstallationId: vi.fn(),
  listInstallationRepos: vi.fn(),
  listBranches: vi.fn(),
  listFiles: vi.fn(),
  readRepoFile: vi.fn(),
}));
vi.mock('@/core/github/app', () => github);

const queue = vi.hoisted(() => ({
  enqueueBuild: vi.fn(),
  stopBuild: vi.fn(),
  siteAddressChanged: vi.fn(),
}));
vi.mock('@/core/queue', () => ({ ...queue, enqueueGithubEvent: vi.fn(), queueHealth: vi.fn() }));

const OWNER = 7;
const GITHUB_ID = 99;
const app = createApp();
const as = async (userId: number) => `token=${await jwtUtils.sign({ userId, role: 'USER' })}`;

const user = {
  id: OWNER,
  githubId: BigInt(GITHUB_ID),
  status: 'ACTIVE',
  plan: { name: 'Free', maxProjects: 3 },
  _count: { projects: 0 },
};

beforeEach(() => {
  vi.resetAllMocks();
  db.user.findUnique.mockResolvedValue(user);
  db.project.findUnique.mockResolvedValue(null);
  db.project.create.mockResolvedValue({ id: 3, environments: [{ id: 8 }] });
  github.getRepository.mockResolvedValue({ id: 500, private: true, ownerId: GITHUB_ID });
});

afterAll(async () => {
  const { rm } = await import('node:fs/promises');
  await rm(dirs.root, { recursive: true, force: true });
});

const body = {
  name: 'My App',
  repoFullName: 'octo/site',
  envVars: [{ key: 'API_KEY', value: 'sk-secret', isSecret: true }],
};
const create = async (payload: object = body) =>
  request(app)
    .post('/api/v1/projects')
    .set('Cookie', await as(OWNER))
    .send(payload);

interface Created {
  data: {
    slug: string;
    repoId: bigint;
    environments: {
      create: {
        name: string;
        branch: string;
        envVars: { create: { key: string; valueEncrypted: string }[] };
      }[];
    };
  };
}
const created = () => (db.project.create.mock.calls[0]![0] as Created).data;

describe('create a project (T11)', () => {
  it('makes one environment, for the chosen branch', async () => {
    const res = await create({ ...body, defaultBranch: 'trunk' });
    expect(res.status).toBe(201);

    // Its subdomain: the name and four digits.
    expect(created().slug).toMatch(/^my-app-\d{4}$/);
    expect(created().repoId).toBe(500n);
    expect(created().environments.create.map((e) => [e.name, e.branch])).toEqual([
      ['production', 'trunk'],
    ]);
    // The client starts the first deployment on this one.
    expect(res.body).toMatchObject({ data: { id: 3, environmentId: 8 } });
  });

  it('stores the first variables encrypted', async () => {
    await create();
    const [variable] = created().environments.create[0]!.envVars.create;
    expect(variable!.valueEncrypted).not.toContain('sk-secret');
    expect(decryptSecret(variable!.valueEncrypted)).toBe('sk-secret');
  });

  it('refuses a repository that is not the user’s own, or that the App cannot see', async () => {
    // Someone else installed the App on it: readable by the App, not this user's.
    github.getRepository.mockResolvedValueOnce({ id: 500, private: true, ownerId: 12345 });
    const foreign = await create();
    github.getRepository.mockResolvedValueOnce(null);
    const unknown = await create();

    expect(foreign.status).toBe(400);
    // The same answer, so a private repository cannot be probed for.
    expect(foreign.body).toEqual(unknown.body);
    expect(db.project.create).not.toHaveBeenCalled();
  });

  it('refuses a full plan and a suspended account', async () => {
    db.user.findUnique.mockResolvedValueOnce({ ...user, _count: { projects: 3 } });
    expect((await create()).status).toBe(403);
    db.user.findUnique.mockResolvedValueOnce({ ...user, status: 'SUSPENDED' });
    expect((await create()).status).toBe(403);
    expect(github.getRepository).not.toHaveBeenCalled();
  });

  it('validates the body', async () => {
    expect((await create({ name: 'x' })).status).toBe(400);
    expect((await create({ ...body, repoFullName: 'no-slash' })).status).toBe(400);
    expect((await create({ ...body, defaultBranch: '../../x' })).status).toBe(400);
    expect(db.project.create).not.toHaveBeenCalled();
  });
});

describe('read and change projects (T11)', () => {
  it('moves production to the new branch when the project’s branch changes', async () => {
    db.project.findUnique.mockResolvedValue({ id: 3, userId: OWNER, defaultBranch: 'main' });
    db.project.update.mockResolvedValue({ id: 3 });
    const res = await request(app)
      .patch('/api/v1/projects/3')
      .set('Cookie', await as(OWNER))
      .send({ defaultBranch: 'trunk' });
    expect(res.status).toBe(200);
    expect(db.environment.updateMany).toHaveBeenCalledWith({
      where: { projectId: 3, name: 'production', branch: 'main' },
      data: { branch: 'trunk' },
    });
  });

  it('changes the address only to a valid name that no other project has', async () => {
    const change = async (slug: string) =>
      request(app)
        .patch('/api/v1/projects/3')
        .set('Cookie', await as(OWNER))
        .send({ slug });
    let taken: { id: number } | null = null;
    db.project.findUnique.mockImplementation((query: { where: { slug?: string } }) =>
      Promise.resolve(query.where.slug ? taken : { id: 3, userId: OWNER, defaultBranch: 'main' }),
    );
    db.project.update.mockResolvedValue({ id: 3 });

    for (const bad of ['ab', 'a--b', '-ab', 'my shop', 'a.b.c', 'admin']) {
      expect((await change(bad)).status, bad).toBe(400);
    }
    taken = { id: 9 };
    const refused = await change('shop');
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: { message: expect.stringContaining('shop') } });
    expect(db.project.update).not.toHaveBeenCalled();
    expect(queue.siteAddressChanged).not.toHaveBeenCalled();

    taken = null;
    expect((await change('My-Shop')).status).toBe(200);
    expect(db.project.update.mock.calls[0]![0]).toMatchObject({ data: { slug: 'my-shop' } });
    // The worker is told, so the new address does not wait for its next round.
    expect(queue.siteAddressChanged.mock.calls).toEqual([[3]]);
  });

  it('lists each project with its address, picture and last deployment', async () => {
    const takenAt = new Date('2026-12-27T14:00:00Z');
    const last = { id: 9, status: 'SUCCESS', createdAt: takenAt };
    db.project.findMany.mockResolvedValue([
      {
        id: 3,
        slug: 'shop-2591',
        preview: { takenAt },
        environments: [{ currentDeploymentId: 9, domains: [] }],
        deployments: [last],
      },
      { id: 4, slug: 'api-1000', preview: null, environments: [], deployments: [] },
    ]);
    db.project.count.mockResolvedValue(2);
    const res = await request(app)
      .get('/api/v1/projects')
      .set('Cookie', await as(OWNER));
    expect((res.body as { data: unknown }).data).toEqual([
      {
        id: 3,
        slug: 'shop-2591',
        url: 'http://shop-2591.localhost',
        live: true,
        previewAt: takenAt.toISOString(),
        lastDeployment: { ...last, createdAt: takenAt.toISOString() },
      },
      {
        id: 4,
        slug: 'api-1000',
        url: 'http://api-1000.localhost',
        live: false,
        previewAt: null,
        lastDeployment: null,
      },
    ]);
  });

  it('gives the picture of a site to its owner only', async () => {
    db.project.findUnique.mockResolvedValue({
      userId: OWNER,
      preview: { image: new Uint8Array([1, 2, 3]) },
    });
    const get = async (userId: number) =>
      request(app)
        .get('/api/v1/projects/3/preview')
        .set('Cookie', await as(userId));
    const res = await get(OWNER);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.body).toEqual(Buffer.from([1, 2, 3]));
    expect((await get(8)).status).toBe(404);
  });

  it('says which address each environment gets', async () => {
    db.project.findUnique.mockResolvedValue({ id: 3, userId: OWNER, slug: 'shop-2591' });
    db.environment.findMany.mockResolvedValue([{ id: 8, name: 'production', domains: [] }]);
    const res = await request(app)
      .get('/api/v1/projects/3/environments')
      .set('Cookie', await as(OWNER));
    expect(res.body).toMatchObject({ data: [{ id: 8, url: 'http://shop-2591.localhost' }] });
  });

  it('puts the user’s own domain before the platform address', async () => {
    const cookie = await as(OWNER);
    const domains = [{ hostname: 'shop.example.com' }];
    db.project.findMany.mockResolvedValue([
      {
        id: 3,
        slug: 'shop-2591',
        preview: null,
        environments: [{ currentDeploymentId: 9, domains }],
        deployments: [],
      },
    ]);
    db.project.count.mockResolvedValue(1);
    const list = await request(app).get('/api/v1/projects').set('Cookie', cookie);
    expect(list.body).toMatchObject({ data: [{ id: 3, url: 'https://shop.example.com' }] });

    db.project.findUnique.mockResolvedValue({ id: 3, userId: OWNER, slug: 'shop-2591' });
    db.environment.findMany.mockResolvedValue([{ id: 8, name: 'production', domains }]);
    const envs = await request(app).get('/api/v1/projects/3/environments').set('Cookie', cookie);
    expect((envs.body as { data: unknown }).data).toEqual([
      {
        id: 8,
        name: 'production',
        url: 'https://shop.example.com',
        platformUrl: 'http://shop-2591.localhost',
      },
    ]);
    // Only a domain that is served: not one that waits for DNS, and not one that redirects.
    const query = db.environment.findMany.mock.calls[0]![0] as {
      select: { domains: { where: unknown } };
    };
    expect(query.select.domains.where).toEqual({
      sslStatus: { in: ['VERIFIED', 'ACTIVE'] },
      redirectTo: null,
    });
  });

  const owned = { id: 3, userId: OWNER, name: 'My App' };

  it('lists the caller’s projects page by page', async () => {
    db.project.findMany.mockResolvedValue([
      { ...owned, slug: 'my-app-2591', preview: null, environments: [], deployments: [] },
    ]);
    db.project.count.mockResolvedValue(1);

    const res = await request(app)
      .get('/api/v1/projects?limit=5')
      .set('Cookie', await as(OWNER))
      .expect(200);

    expect(res.body).toMatchObject({ meta: { total: 1, limit: 5 } });
    expect(db.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: OWNER }, take: 5 }),
    );
  });

  it('shows a project with its environments', async () => {
    db.project.findUnique.mockResolvedValue({ ...owned, environments: [{ id: 5 }] });

    const res = await request(app)
      .get('/api/v1/projects/3')
      .set('Cookie', await as(OWNER))
      .expect(200);

    expect(res.body).toMatchObject({ data: { environments: [{ id: 5 }] } });
    expect(db.project.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 3 } }),
    );
  });

  it('deletes a project and stops the builds it has running', async () => {
    db.project.findUnique.mockResolvedValue({ id: 3, userId: OWNER });
    db.deployment.findMany.mockResolvedValue([{ id: 31 }]);
    queue.stopBuild.mockRejectedValue(new Error('Redis is away'));
    await request(app)
      .delete('/api/v1/projects/3')
      .set('Cookie', await as(OWNER))
      .expect(204);
    expect(db.project.delete).toHaveBeenCalledWith({ where: { id: 3 } });
    expect(queue.stopBuild).toHaveBeenCalledWith(31);
  });

  it('hides other users’ projects from every route', async () => {
    db.project.findUnique.mockResolvedValue(owned);
    db.environment.findUnique.mockResolvedValue({ id: 5, project: { userId: OWNER } });
    const cookie = await as(8);

    await request(app).get('/api/v1/projects/3').set('Cookie', cookie).expect(404);
    await request(app).get('/api/v1/projects/3/environments').set('Cookie', cookie).expect(404);
    await request(app).delete('/api/v1/projects/3').set('Cookie', cookie).expect(404);
    await request(app)
      .patch('/api/v1/projects/3')
      .set('Cookie', cookie)
      .send({ name: 'mine' })
      .expect(404);
    await request(app).get('/api/v1/environments/5').set('Cookie', cookie).expect(404);
    await request(app)
      .patch('/api/v1/environments/5')
      .set('Cookie', cookie)
      .send({ branch: 'x' })
      .expect(404);

    expect(db.project.delete).not.toHaveBeenCalled();
    expect(db.project.update).not.toHaveBeenCalled();
    expect(db.environment.update).not.toHaveBeenCalled();
  });

  it('changes an environment’s branch', async () => {
    db.environment.findUnique.mockResolvedValue({ id: 5, project: { userId: OWNER } });
    db.environment.update.mockResolvedValue({ id: 5, branch: 'release/2.0' });

    const res = await request(app)
      .patch('/api/v1/environments/5')
      .set('Cookie', await as(OWNER))
      .send({ branch: 'release/2.0' })
      .expect(200);

    expect(res.body).toMatchObject({ data: { branch: 'release/2.0' } });
    expect(db.environment.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5 }, data: { branch: 'release/2.0' } }),
    );
  });

  it('refuses a name that git would not accept', async () => {
    const cookie = await as(OWNER);
    for (const branch of ['', 'a b', '../main', 'a/../b', '-x', 'x/', 'x.lock', 'a//b', 'a?b']) {
      await request(app)
        .patch('/api/v1/environments/5')
        .set('Cookie', cookie)
        .send({ branch })
        .expect(400);
    }
    await request(app).get('/api/v1/environments/99999999999').set('Cookie', cookie).expect(400);
    expect(db.environment.update).not.toHaveBeenCalled();
  });
});

describe('GET /github/repos (T11)', () => {
  const repos = async () =>
    request(app)
      .get('/api/v1/github/repos')
      .set('Cookie', await as(OWNER));

  it('lists the repositories of the user’s installation', async () => {
    github.getUserInstallationId.mockResolvedValue(42);
    github.listInstallationRepos.mockResolvedValue([{ fullName: 'octo/site' }]);

    const res = await repos();

    expect(res.body).toMatchObject({ data: [{ fullName: 'octo/site' }] });
    expect(github.getUserInstallationId).toHaveBeenCalledWith(GITHUB_ID);
    expect(github.listInstallationRepos).toHaveBeenCalledWith(42);
  });

  it('says so, with a code the client knows, when the App is not installed', async () => {
    github.getUserInstallationId.mockResolvedValue(null);
    const res = await repos();
    expect(res.status).toBe(409);
    expect((res.body as { error: { code: string } }).error.code).toBe('GITHUB_APP_NOT_INSTALLED');
  });

  it('gives the page where the App is installed', async () => {
    github.getAppInstallUrl.mockResolvedValue('https://github.com/apps/dc/installations/new');
    const res = await request(app)
      .get('/api/v1/github/install-url')
      .set('Cookie', await as(OWNER))
      .expect(200);
    expect(res.body).toMatchObject({
      data: { url: 'https://github.com/apps/dc/installations/new' },
    });
  });
});

describe('what a repository is built with', () => {
  const detect = async (query: object) =>
    request(app)
      .get('/api/v1/github/build')
      .query(query)
      .set('Cookie', await as(OWNER));
  const repo = { repo: 'octo/site', branch: 'main' };

  it('names the framework and the files that carry malware', async () => {
    github.listFiles.mockResolvedValue([
      'package.json',
      'package-lock.json',
      'next.config.mjs',
      'init',
    ]);
    github.readRepoFile.mockImplementation((_repo: string, path: string) =>
      Promise.resolve(
        path.endsWith('package.json')
          ? '{"dependencies":{"next":"15"},"scripts":{"build":"node init && next build"}}'
          : path.endsWith('init')
            ? `init();${' '.repeat(300)}${'x'.repeat(2000)}`
            : 'export default {};',
      ),
    );
    const res = await detect(repo);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data: { framework: 'Next.js', kind: 'server', installCommand: 'npm ci', malware: ['init'] },
    });
  });

  it('answers only for the user’s own repository', async () => {
    github.getRepository.mockResolvedValue({ id: 500, private: true, ownerId: 12345 });
    expect((await detect(repo)).status).toBe(400);
    expect((await detect({ ...repo, root: '../x' })).status).toBe(400);
    expect(github.listFiles).not.toHaveBeenCalled();
  });
});

import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { DeploymentEvent } from '@deploycraft/shared';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { encryptSecret } from '@/core/secrets';
import type { Run } from '@/worker/core';
import { errorIn } from '@/worker/core/cause';
import { buildDeployment } from '@/worker/jobs/build';

const dirs = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'worker-test-'));
  fs.writeFileSync(path.join(root, 'key'), 'ab'.repeat(32));
  process.env.SECRETS_KEY_FILE = path.join(root, 'key');
  process.env.CADDY_SITES_DIR = path.join(root, 'sites');
  return { root, sites: path.join(root, 'sites') };
});

const db = vi.hoisted(() => ({
  deployment: { updateMany: vi.fn(), findUnique: vi.fn() },
  deploymentStep: { create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
  buildLog: { createMany: vi.fn(), deleteMany: vi.fn() },
  environment: { findUnique: vi.fn(), update: vi.fn() },
  project: { update: vi.fn() },
  usageDaily: { aggregate: vi.fn() },
  $executeRaw: vi.fn(),
}));
vi.mock('@/core/db', () => ({ prisma: db }));

const SECRET = 'sk-very-secret-value';
const route = () => readFile(join(dirs.sites, 'env-5.caddy'), 'utf8').catch(() => null);
let calls: string[];
let events: DeploymentEvent[];
let filesSeen: Record<string, string>;

/** Stands in for git and docker. `fail` picks the command that goes wrong. */
const fakeRun =
  (fail: (line: string) => boolean = () => false): Run =>
  async (command, args, options = {}) => {
    const line = `${command} ${args.join(' ')}`;
    calls.push(line);
    options.signal?.throwIfAborted();
    if (command === 'git' && args[0] === 'checkout') {
      await writeFile(
        join(options.cwd!, 'package.json'),
        '{"scripts":{"build":"vite build"},"devDependencies":{"vite":"8"}}',
      );
    }
    if (args[0] === 'build') {
      options.onLine?.(`building with ${SECRET} and ghs_token`);
      const meta = join(args[args.indexOf('--file') + 1]!, '..');
      filesSeen.dockerfile = await readFile(join(meta, 'Dockerfile'), 'utf8');
      filesSeen.env = await readFile(join(meta, '../secrets/buildenv'), 'utf8');
    }
    if (args[0] === 'ps') {
      for (const id of [11, 31, 40]) options.onLine?.(`dc-p3-e5-d${id}`);
    }
    if (fail(line)) throw new Error(`"${command} ${args[0]}" exited with code 1`);
  };

const build = (run = fakeRun(), signal = new AbortController().signal, timeoutMs?: number) =>
  buildDeployment(
    31,
    {
      run,
      getToken: () => Promise.resolve('ghs_token'),
      publish: (event) => Promise.resolve(events.push(event)),
    },
    signal,
    timeoutMs,
  );

/** What the worker last wrote on the deployment row. */
const result = () =>
  db.deployment.updateMany.mock.calls.at(-1)![0] as { data: Record<string, unknown> };
const steps = () =>
  db.deploymentStep.create.mock.calls.map(
    ([args]) => (args as { data: { name: string } }).data.name,
  );

beforeEach(async () => {
  vi.resetAllMocks();
  calls = [];
  events = [];
  filesSeen = {};
  await rm(dirs.sites, { recursive: true, force: true });

  db.deployment.updateMany.mockResolvedValue({ count: 1 });
  db.deployment.findUnique.mockImplementation((args: { include?: unknown }) =>
    Promise.resolve(
      args.include
        ? {
            id: 31,
            commitSha: 'c'.repeat(40),
            project: {
              id: 3,
              userId: 7,
              slug: 'my-app',
              repoFullName: 'octo/site',
              status: 'ACTIVE',
              user: {
                status: 'ACTIVE',
                plan: { name: 'Free', buildMinutes: 300, bandwidthGb: 10 },
              },
              rootDirectory: null,
              nodeVersion: null,
              installCommand: null,
              buildCommand: null,
              outputDirectory: null,
            },
            environment: {
              id: 5,
              name: 'production',
              envVars: [{ key: 'API_KEY', valueEncrypted: encryptSecret(SECRET), isSecret: true }],
            },
          }
        : { status: 'BUILDING' },
    ),
  );
  db.usageDaily.aggregate.mockResolvedValue({ _sum: { buildMinutes: null, bandwidth: null } });
  db.$executeRaw.mockResolvedValue(1);
  db.deploymentStep.create.mockResolvedValue({ id: 1 });
  db.environment.findUnique.mockResolvedValue({ currentDeploymentId: 11 });
});

afterAll(() => rm(dirs.root, { recursive: true, force: true }));

describe('build worker (T12, T13)', () => {
  it('clones, builds, pushes, and puts the site online', async () => {
    await build();

    expect(steps()).toEqual([
      'CLONE',
      'INSTALL',
      'BUILD',
      'PUSH',
      'START',
      'HEALTH_CHECK',
      'TRAFFIC_SWITCH',
      'CLEANUP',
    ]);
    expect(calls).toContain('docker push localhost:5000/project-3:31');
    expect(calls.find((c) => c.startsWith('docker run'))).toContain('--network deploycraft-apps');
    expect(await route()).toContain(
      'http://my-app.localhost {\n\timport usage u7-p3\n\treverse_proxy dc-p3-e5-d31:8080',
    );
    // The build takes one minute of the owner's plan.
    expect(db.$executeRaw).toHaveBeenCalledTimes(1);
    expect(db.environment.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { currentDeploymentId: 31, status: 'HEALTHY' },
    });
    expect(result().data).toMatchObject({
      status: 'SUCCESS',
      url: 'http://my-app.localhost',
      imageRef: 'localhost:5000/project-3:31',
    });
    expect(db.project.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { framework: 'Vite' },
    });
    const logs = events.flatMap((e) => (e.type === 'log' ? [e.line] : []));
    expect(logs).toContain('Your site is live: http://my-app.localhost');
    // The old container goes, a newer one that is still starting stays.
    expect(calls).toContain('docker rm --force dc-p3-e5-d11');
    expect(events.at(-1)).toMatchObject({ type: 'status', status: 'SUCCESS' });
  });

  it.each([
    [{ buildMinutes: 300, bandwidth: 0n }, "Free plan's 300 build minutes"],
    [{ buildMinutes: 1, bandwidth: 10_000_000_000n }, "Free plan's 10 GB of bandwidth"],
  ])('does not build when the plan is used up: %o', async (_sum, reason) => {
    db.usageDaily.aggregate.mockResolvedValue({ _sum });
    await build();
    expect(result().data).toMatchObject({ status: 'FAILED' });
    expect(result().data.errorMessage).toContain(reason);
    expect(calls).toEqual([]);
    expect(db.$executeRaw).not.toHaveBeenCalled();
  });

  it('keeps secrets out of logs, arguments and the Dockerfile', async () => {
    await build();

    expect(filesSeen.env).toContain(`API_KEY='${SECRET}'`);
    expect(filesSeen.dockerfile).not.toContain(SECRET);
    expect(calls.join('\n')).not.toContain(SECRET);
    expect(calls.join('\n')).not.toContain('ghs_token');
    const logs = events.flatMap((e) => (e.type === 'log' ? [e.line] : []));
    expect(logs).toContain('building with *** and ***');
  });

  it('records a failed build and leaves the live site alone', async () => {
    await build(fakeRun((line) => line.includes('docker build')));

    expect(result().data.status).toBe('FAILED');
    expect(result().data.errorMessage).toContain('building with ***');
    expect(calls.some((c) => c.startsWith('docker run'))).toBe(false);
    expect(await route()).toBeNull();
    expect(db.environment.update).not.toHaveBeenCalled();
  });

  it('says why a build failed, in the words of the app and not of Docker', async () => {
    await build((command, args, options) => {
      if (args[0] !== 'build' || args.includes('--target'))
        return fakeRun()(command, args, options);
      for (const line of [
        '#12 21.22   Collecting page data using 3 workers ...',
        '#12 22.15 \u001b[31mError: Missing MONGODB_URI environment variable\u001b[39m',
        '#12 22.67 Error: Failed to collect page data for /api/contacts',
        'ERROR: failed to build: failed to solve: exit code: 1',
      ]) {
        options?.onLine?.(line);
      }
      return Promise.reject(new Error('"docker build" exited with code 1'));
    });

    const [reason, , ...tail] = (result().data.errorMessage as string).split('\n');
    expect(reason).toBe(
      'Missing MONGODB_URI environment variable. Add MONGODB_URI to the Environment variables, then deploy again.',
    );
    expect(tail.join('\n')).toContain('Failed to collect page data');
    expect(tail.join('\n')).not.toContain('\u001b');
  });

  it.each([
    ['#9 3.1 npm error Missing script: "build"', 'Missing script: "build"'],
    ['#9 3.1 npm error code ERESOLVE', null],
    ['#9 3.1 Type error: Property x does not exist', 'Type error: Property x does not exist'],
    ['#9 3.1 sh: vite: not found', 'sh: vite: not found'],
    ['#9 3.1 ReferenceError: foo is not defined', 'ReferenceError: foo is not defined'],
    ['ERROR: failed to solve: exit code: 1', null],
    ['✓ Compiled with 0 errors', null],
  ])('reads the error in %s', (line, cause) => {
    expect(errorIn(line)).toBe(cause);
  });

  it('keeps the old route when Caddy refuses the new one', async () => {
    await build();
    const before = await route();
    db.environment.update.mockClear();
    calls = [];

    await build(fakeRun((line) => line.includes('caddy reload')));

    expect(result().data.status).toBe('FAILED');
    expect(await route()).toBe(before);
    expect(calls).toContain('docker rm --force dc-p3-e5-d31');
    expect(db.environment.update).not.toHaveBeenCalled();
  });

  it('does not replace a newer deployment that is already live', async () => {
    db.environment.findUnique.mockResolvedValue({ currentDeploymentId: 40 });

    await build();

    expect(result().data).toMatchObject({
      status: 'CANCELLED',
      errorMessage: 'A newer deployment is already live',
    });
    expect(await route()).toBeNull();
  });

  it('stops on cancel', async () => {
    const cancel = new AbortController();
    const run = fakeRun();
    await build((command, args, options) => {
      if (args[0] === 'build') cancel.abort();
      return run(command, args, options);
    }, cancel.signal);

    expect(result().data).toMatchObject({ status: 'CANCELLED', errorMessage: null });
    expect(calls.some((c) => c.startsWith('docker push'))).toBe(false);
  });

  it('fails a build that takes too long', async () => {
    const run = fakeRun();
    await build(
      async (command, args, options) => {
        // On a busy machine the time can be up before the build starts.
        if (args[0] === 'build' && !options!.signal!.aborted) {
          await new Promise((done) => options!.signal!.addEventListener('abort', done));
        }
        return run(command, args, options);
      },
      undefined,
      200,
    );

    expect(result().data).toMatchObject({
      status: 'FAILED',
      errorMessage: 'The build took longer than 10 minutes',
    });
  });

  it('runs nothing for a deployment that was cancelled while it waited', async () => {
    db.deployment.updateMany.mockResolvedValue({ count: 0 });
    await build();
    expect(calls).toEqual([]);
  });
});

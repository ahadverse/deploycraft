import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectBuild } from '@/core/frameworks';
import { siteHost } from '@/worker/core';
import { projectFolder, refuseMalware } from '@/worker/jobs/build/source';
import { envFile, planBuild } from '@/worker/jobs/build/static';

const NAME = 'project-7';
const settings = {
  nodeVersion: null,
  installCommand: null,
  buildCommand: null,
  outputDirectory: null,
};
const nothing = { packageJson: null, pnpmLock: false, yarnLock: false, npmLock: false };
const vite = { ...nothing, packageJson: { scripts: { build: 'vite build' } }, npmLock: true };

describe('static build plan (T12)', () => {
  it('only copies the files of a plain HTML site', () => {
    const plan = planBuild(settings, nothing, NAME);
    expect(plan.compiles).toBe(false);
    expect(plan.dockerfile).toContain('COPY . /srv');
    expect(plan.dockerfile).not.toContain('FROM node');
  });

  it('installs and builds a Node project, then serves dist', () => {
    const plan = planBuild(settings, vite, NAME);
    expect(plan.dockerfile).toContain('FROM node:24-alpine AS project-7-install');
    expect(plan.dockerfile).toContain('COPY --from=project-7-build /app/dist /srv');
    expect(plan.files['install.sh']).toContain('npm ci');
    expect(plan.files['build.sh']).toContain('npm run build');
  });

  it('follows the lock file and the project settings', () => {
    const pnpm = planBuild(settings, { ...vite, npmLock: false, pnpmLock: true }, NAME);
    expect(pnpm.files['install.sh']).toContain('corepack enable');
    expect(pnpm.files['install.sh']).toContain('pnpm install --frozen-lockfile');

    const own = planBuild(
      { nodeVersion: 'v22.3', installCommand: 'i', buildCommand: 'b', outputDirectory: './out/' },
      vite,
      NAME,
    );
    expect(own.dockerfile).toContain('FROM node:22.3-alpine');
    expect(own.dockerfile).toContain('/app/out /srv');
    expect(own.files['build.sh']).toMatch(/\nb\n$/);
  });

  it('runs a Next.js app as a server, on the port the proxy uses', () => {
    const next = {
      ...nothing,
      npmLock: true,
      packageJson: {
        scripts: { build: 'next build', start: 'next start' },
        dependencies: { next: '15', express: '5' },
      },
    };
    const plan = planBuild(settings, next, NAME);
    expect(plan).toMatchObject({ kind: 'server', framework: 'Next.js' });
    expect(plan.dockerfile).toContain('USER node');
    expect(plan.dockerfile).not.toContain('/srv');
    expect(plan.files['start.sh']).toMatch(/PORT=8080 .*\nexec npm run start\n$/);

    // Exported to files, or asked for files in the settings: no server.
    const exported = planBuild(settings, { ...next, nextConfig: "output: 'export'" }, NAME);
    expect(exported.dockerfile).toContain('/app/out /srv');
    expect(planBuild({ ...settings, outputDirectory: 'out' }, next, NAME).kind).toBe('static');
  });

  it('puts the project in every stage and command, so its build cache can be found', () => {
    const server = {
      ...vite,
      packageJson: { scripts: { build: 'x', start: 'next start' }, dependencies: { next: '15' } },
    };
    for (const found of [nothing, vite, server]) {
      const lines = planBuild(settings, found, NAME).dockerfile.split('\n');
      for (const line of lines.filter((text) => /^(FROM|RUN) /.test(text))) {
        expect(line).toMatch(/\bproject-7-(install|build|site)\b/);
      }
    }
  });

  it('knows where each framework writes its files', () => {
    const output = (dependencies: Record<string, string>) =>
      detectBuild({ ...nothing, packageJson: { dependencies } }).outputDirectory;
    expect(output({ vite: '7' })).toBe('dist');
    expect(output({ 'react-scripts': '5' })).toBe('build');
    expect(output({ gatsby: '5', express: '5' })).toBe('public');
  });

  it('runs an Express app only when it has a start script', () => {
    const express = { dependencies: { express: '5' } };
    const kind = (packageJson: object) => detectBuild({ ...nothing, packageJson }).kind;
    expect(kind({ ...express, scripts: { start: 'node server.js' } })).toBe('server');
    expect(kind(express)).toBe('static');
  });

  it('refuses a repository with code hidden behind blanks', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'malware-'));
    await writeFile(join(dir, 'next.config.mjs'), 'export default {};\n');
    await expect(refuseMalware(dir)).resolves.toBeUndefined();

    await writeFile(join(dir, 'init'), `init();${' '.repeat(300)}${'x'.repeat(2000)}`);
    await expect(refuseMalware(dir)).rejects.toThrow('Malware found in the repository: init');
    await rm(dir, { recursive: true, force: true });
  });

  it('keeps user settings out of the Dockerfile', () => {
    const plan = planBuild({ ...settings, buildCommand: 'x\nFROM evil' }, vite, NAME);
    expect(plan.dockerfile).not.toContain('evil');

    for (const bad of [
      { outputDirectory: '../etc' },
      { outputDirectory: '/etc' },
      { outputDirectory: 'dist /srv\nRUN id' },
      { nodeVersion: '24\nRUN id' },
    ]) {
      expect(() => planBuild({ ...settings, ...bad }, vite, NAME)).toThrow();
    }
  });

  const tricky = { A: `it's $HOME "quoted"`, B: 'two\nlines', C: '`id`; rm -rf /' };

  it('refuses a name that is not a variable name', () => {
    expect(() => envFile({ 'A;id': '1' })).toThrow();
  });

  // Needs a POSIX shell, which CI has.
  it.skipIf(process.platform === 'win32')('loads every value exactly in sh', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'env-'));
    await writeFile(join(dir, 'env'), envFile(tricky));
    const script = 'set -a; . "$1"; printf "%s|%s|%s" "$A" "$B" "$C"';
    const out = execFileSync('sh', ['-c', script, 'sh', join(dir, 'env')], { encoding: 'utf8' });
    expect(out).toBe(Object.values(tricky).join('|'));
    await rm(dir, { recursive: true, force: true });
  });

  it('stays inside the clone for the root directory', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'clone-'));
    const clone = join(dir, 'source');
    await mkdir(join(clone, 'web'), { recursive: true });
    // A junction on Windows, which needs no extra rights.
    await symlink(dir, join(clone, 'out'), 'junction');

    await expect(projectFolder(clone, 'web')).resolves.toContain('web');
    for (const bad of ['..', 'out', 'missing', dir]) {
      await expect(projectFolder(clone, bad)).rejects.toThrow('not in the repository');
    }
    await rm(dir, { recursive: true, force: true });
  });
});

describe('site host (T13)', () => {
  it('gives production the plain slug', () => {
    expect(siteHost('my-app', 'production')).toBe('my-app.localhost');
    expect(siteHost('my-app', 'Staging')).toBe('my-app--staging.localhost');
    expect(siteHost('a'.repeat(63), 'staging').split('.')[0]).toHaveLength(63);
    expect(() => siteHost('bad host {', 'production')).toThrow();
  });
});

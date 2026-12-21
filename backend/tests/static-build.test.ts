import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { siteHost } from '@/worker/core';
import { projectFolder } from '@/worker/jobs/build/source';
import { envFile, planStaticBuild } from '@/worker/jobs/build/static';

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
    const plan = planStaticBuild(settings, nothing);
    expect(plan.compiles).toBe(false);
    expect(plan.dockerfile).toContain('COPY . /srv');
    expect(plan.dockerfile).not.toContain('FROM node');
  });

  it('installs and builds a Node project, then serves dist', () => {
    const plan = planStaticBuild(settings, vite);
    expect(plan.dockerfile).toContain('FROM node:24-alpine AS install');
    expect(plan.dockerfile).toContain('COPY --from=build /app/dist /srv');
    expect(plan.files['install.sh']).toContain('npm ci');
    expect(plan.files['build.sh']).toContain('npm run build');
  });

  it('follows the lock file and the project settings', () => {
    const pnpm = planStaticBuild(settings, { ...vite, npmLock: false, pnpmLock: true });
    expect(pnpm.files['install.sh']).toContain('corepack enable');
    expect(pnpm.files['install.sh']).toContain('pnpm install --frozen-lockfile');

    const own = planStaticBuild(
      { nodeVersion: 'v22.3', installCommand: 'i', buildCommand: 'b', outputDirectory: './out/' },
      vite,
    );
    expect(own.dockerfile).toContain('FROM node:22.3-alpine');
    expect(own.dockerfile).toContain('/app/out /srv');
    expect(own.files['build.sh']).toMatch(/\nb\n$/);
  });

  it('keeps user settings out of the Dockerfile', () => {
    const plan = planStaticBuild({ ...settings, buildCommand: 'x\nFROM evil' }, vite);
    expect(plan.dockerfile).not.toContain('evil');

    for (const bad of [
      { outputDirectory: '../etc' },
      { outputDirectory: '/etc' },
      { outputDirectory: 'dist /srv\nRUN id' },
      { nodeVersion: '24\nRUN id' },
    ]) {
      expect(() => planStaticBuild({ ...settings, ...bad }, vite)).toThrow();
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

import { readFile, realpath, rm, stat } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { MALWARE_FOUND } from '@deploycraft/shared';
import { hidesCode, SUSPECT_FILES } from '@/core/malware';
import type { Run, RunOptions } from '@/worker/core';
import { BuildError, type ProjectFiles } from './static';

/** Downloads one commit of a repository into the empty folder `dir`. */
export async function fetchSource(
  source: { repoFullName: string; commitSha: string; token: string; dir: string },
  run: Run,
  options: Pick<RunOptions, 'signal' | 'onLine'>,
) {
  const basic = Buffer.from(`x-access-token:${source.token}`).toString('base64');
  const env = {
    GIT_TERMINAL_PROMPT: '0',
    // The token goes in through the environment: an argument shows up in the process list,
    // and a token in the URL would be saved to .git/config.
    GIT_CONFIG_COUNT: '2',
    GIT_CONFIG_KEY_0: 'http.https://github.com/.extraHeader',
    GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
    // Shell scripts in the repo must keep their line endings, whatever the host prefers.
    GIT_CONFIG_KEY_1: 'core.autocrlf',
    GIT_CONFIG_VALUE_1: 'false',
  };
  const git = (...args: string[]) => run('git', args, { ...options, cwd: source.dir, env });

  await git('init', '--quiet');
  const url = `https://github.com/${source.repoFullName}.git`;
  await git('fetch', '--quiet', '--depth', '1', url, source.commitSha);
  await git('checkout', '--quiet', 'FETCH_HEAD');
  await rm(join(source.dir, '.git'), { recursive: true, force: true });
}

/** The project's root directory in the clone. A path or symlink leading outside is refused. */
export async function projectFolder(clone: string, rootDirectory: string | null): Promise<string> {
  const missing = new BuildError(`Root directory "${rootDirectory}" is not in the repository`);
  const base = await realpath(clone);
  const folder = await realpath(resolve(base, rootDirectory || '.')).catch(() => {
    throw missing;
  });
  if (folder !== base && !folder.startsWith(base + sep)) throw missing;
  if (!(await stat(folder)).isDirectory()) throw missing;
  return folder;
}

export async function inspectProject(folder: string): Promise<ProjectFiles> {
  const has = (name: string) =>
    stat(join(folder, name)).then(
      (found) => found.isFile(),
      () => false,
    );

  let packageJson: ProjectFiles['packageJson'] = null;
  if (await has('package.json')) {
    try {
      const parsed: unknown = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8'));
      packageJson = parsed ?? {};
    } catch {
      throw new BuildError('package.json is not valid JSON');
    }
  }

  let nextConfig: string | null = null;
  for (const name of ['next.config.js', 'next.config.mjs', 'next.config.ts']) {
    if (await has(name)) nextConfig = await readFile(join(folder, name), 'utf8');
  }

  return {
    packageJson,
    nextConfig,
    pnpmLock: await has('pnpm-lock.yaml'),
    yarnLock: await has('yarn.lock'),
    npmLock: await has('package-lock.json'),
  };
}

/** Stops a repository that carries injected malware, before any of its code runs. */
export async function refuseMalware(folder: string): Promise<void> {
  const found: string[] = [];
  for (const name of SUSPECT_FILES) {
    const text = await readFile(join(folder, name), 'utf8').catch(() => '');
    if (hidesCode(text)) found.push(name);
  }
  if (found.length > 0) throw new BuildError(`${MALWARE_FOUND}: ${found.join(', ')}`);
}

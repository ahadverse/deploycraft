import { setTimeout as sleep } from 'node:timers/promises';
import { config } from '@/core/config';
import type { Run, RunOptions } from './exec';
import { idsIn } from './ids';

const ROOT = '/var/lib/registry/docker/registry/v2/repositories';
const inRegistry = (run: Run, command: string[], options?: RunOptions) =>
  run('docker', ['exec', config.REGISTRY_CONTAINER, ...command], options);

// The clean-up deletes layers no image uses. A push in progress has layers and no image yet, so
// the two never run together.
let last: Promise<unknown> = Promise.resolve();
const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
  const mine = last.then(job, job);
  last = mine;
  return mine;
};

export const pushImage = (image: string, run: Run, options: RunOptions): Promise<void> =>
  inTurn(() => run('docker', ['push', image], options));

/** The ids of the projects that have images in the registry. */
export async function registryProjects(run: Run): Promise<number[]> {
  const names: string[] = [];
  // Nothing was pushed yet: there is no folder to list.
  await inRegistry(run, ['ls', ROOT], { onLine: (name) => names.push(name) }).catch(() => {});
  return idsIn(names, /^project-(\d+)$/);
}

/** Deletes every image of these projects from the registry, and the layers only they used. */
export const deleteFromRegistry = (projectIds: number[], run: Run): Promise<void> =>
  inTurn(async () => {
    await inRegistry(run, ['rm', '-rf', ...projectIds.map((id) => `${ROOT}/project-${id}`)]);
    await inRegistry(run, ['registry', 'garbage-collect', '/etc/docker/registry/config.yml']);
    // It remembers which layers it had, and would skip them in the next push.
    await run('docker', ['restart', config.REGISTRY_CONTAINER]);
    for (let attempt = 1; ; attempt += 1) {
      try {
        await inRegistry(run, ['wget', '-q', '-O', '/dev/null', 'http://127.0.0.1:5000/v2/']);
        return;
      } catch (error) {
        if (attempt === 20) throw error;
        await sleep(500);
      }
    }
  });

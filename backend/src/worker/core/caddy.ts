import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from '@/core/config';
import type { Run } from './exec';
import { idsIn } from './ids';

// T13: one Caddy file per environment. The main Caddyfile imports the whole folder.

const siteAddress = (host: string) => (config.APPS_SCHEME === 'http' ? `http://${host}` : host);

/** Makes Caddy write down the visits of a site, for the account they count for. */
export const meterLine = (userId: number, projectId: number) =>
  `\timport usage u${userId}-p${projectId}\n`;

export interface Site {
  host: string;
  userId: number;
  projectId: number;
}

const siteFile = ({ host, userId, projectId }: Site, upstream: string) =>
  `# Written by the build worker. Do not edit.\n${siteAddress(host)} {\n${meterLine(userId, projectId)}\treverse_proxy ${upstream}\n}\n`;

/** Two files with one address make Caddy refuse the whole config. Slugs are reused after a delete. */
async function removeStaleSites(dir: string, keep: string, address: string) {
  for (const name of await readdir(dir)) {
    if (name === keep || !name.endsWith('.caddy')) continue;
    const content = await readFile(join(dir, name), 'utf8');
    if (content.includes(`\n${address} {`)) await rm(join(dir, name), { force: true });
  }
}

const reload = (run: Run) =>
  run('docker', [
    'exec',
    config.CADDY_CONTAINER,
    'caddy',
    'reload',
    '--config',
    '/etc/caddy/Caddyfile',
  ]);

let last: Promise<unknown> = Promise.resolve();
/** One change of the environment files at a time: each one reads them, writes and reloads. */
const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
  const mine = last.then(job, job);
  last = mine;
  return mine;
};

/** Points the environment's host at `upstream`. Caddy reloads without dropping connections. */
export const setRoute = (
  route: Site & { environmentId: number; upstream: string },
  run: Run,
): Promise<void> => inTurn(() => writeRoute(route, run));

async function writeRoute(
  route: Site & { environmentId: number; upstream: string },
  run: Run,
) {
  const dir = config.CADDY_SITES_DIR;
  const name = `env-${route.environmentId}.caddy`;
  const file = join(dir, name);
  const address = siteAddress(route.host);

  await mkdir(dir, { recursive: true });
  const previous = await readFile(file, 'utf8').catch(() => null);
  await removeStaleSites(dir, name, address);

  // Written aside and renamed, so a reload never reads half a file.
  const write = async (content: string) => {
    await writeFile(`${file}.tmp`, content);
    await rename(`${file}.tmp`, file);
  };
  await write(siteFile(route, route.upstream));
  try {
    await reload(run);
  } catch (error) {
    // Caddy still runs the old config: put the file back to match it.
    if (previous === null) await rm(file, { force: true });
    else await write(previous);
    throw error;
  }
}

/**
 * Gives live sites a new host, for projects that changed their address. The container stays the
 * same. All files are written before the one reload, so two projects can trade names. Returns the
 * environments whose address changed.
 */
export const moveRoutes = (sites: Map<number, Site>, run: Run): Promise<number[]> =>
  inTurn(async () => {
    const dir = config.CADDY_SITES_DIR;
    const moves: {
      environmentId: number;
      name: string;
      address: string;
      before: string;
      after: string;
    }[] = [];
    for (const [environmentId, site] of sites) {
      const name = `env-${environmentId}.caddy`;
      const before = await readFile(join(dir, name), 'utf8').catch(() => null);
      const upstream = /^\treverse_proxy (\S+)$/m.exec(before ?? '')?.[1];
      // No file: nothing is served yet, and the next deployment writes it.
      if (before === null || !upstream) continue;
      const after = siteFile(site, upstream);
      if (before === after) continue;
      moves.push({ environmentId, name, address: siteAddress(site.host), before, after });
    }
    if (moves.length === 0) return [];

    const write = async (name: string, content: string) => {
      await writeFile(join(dir, `${name}.tmp`), content);
      await rename(join(dir, `${name}.tmp`), join(dir, name));
    };
    for (const { name, after } of moves) await write(name, after);
    for (const { name, address } of moves) await removeStaleSites(dir, name, address);
    try {
      await reload(run);
    } catch (error) {
      for (const { name, before } of moves) await write(name, before);
      throw error;
    }
    return moves
      .filter(({ before, address }) => !before.includes(`\n${address} {`))
      .map((move) => move.environmentId);
  });

/** The ids of the environments that have a route. */
export const routedEnvironments = async (): Promise<number[]> =>
  idsIn(await readdir(config.CADDY_SITES_DIR).catch(() => []), /^env-(\d+)\.caddy$/);

/** Takes sites offline: their addresses stop answering. */
export const removeRoutes = (environmentIds: number[], run: Run): Promise<void> =>
  inTurn(async () => {
    const files = environmentIds.map((id) => join(config.CADDY_SITES_DIR, `env-${id}.caddy`));
    const before = await Promise.all(files.map((file) => readFile(file, 'utf8')));
    await Promise.all(files.map((file) => rm(file, { force: true })));
    try {
      await reload(run);
    } catch (error) {
      // Still served by the running config: put the files back, so the next try finds them.
      await Promise.all(files.map((file, i) => writeFile(file, before[i]!)));
      throw error;
    }
  });

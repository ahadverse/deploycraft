import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from '@/core/config';
import type { Run } from './exec';

// T13: one Caddy file per environment. The main Caddyfile imports the whole folder.

/** Production is <slug>.<domain>; other environments get <slug>--<name>.<domain>. */
export function siteHost(slug: string, environment: string): string {
  const suffix = environment.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const label = suffix === 'production' ? slug : `${slug}--${suffix}`;
  // Both parts end up in a config file, so nothing but DNS characters may pass.
  if (!/^[a-z0-9-]+$/.test(label)) throw new Error(`Not a usable host name: ${label}`);
  return `${label.slice(0, 63).replace(/-+$/, '')}.${config.APPS_DOMAIN}`;
}

export const siteUrl = (host: string) => `${config.APPS_SCHEME}://${host}`;

const siteAddress = (host: string) => (config.APPS_SCHEME === 'http' ? `http://${host}` : host);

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

/** Points the environment's host at `upstream`. Caddy reloads without dropping connections. */
export async function setRoute(
  route: { environmentId: number; host: string; upstream: string },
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
  await write(
    `# Written by the build worker. Do not edit.\n${address} {\n\treverse_proxy ${route.upstream}\n}\n`,
  );
  try {
    await reload(run);
  } catch (error) {
    // Caddy still runs the old config: put the file back to match it.
    if (previous === null) await rm(file, { force: true });
    else await write(previous);
    throw error;
  }
}

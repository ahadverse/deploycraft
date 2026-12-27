import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import { meterLine, type Run } from '@/worker/core';
import { SITE_PORT } from '../build/static';
import { removeDeleted } from '../remove';
import { syncSiteAddresses } from './routes';

// T40: one Caddy file per verified custom domain. Caddy gets its certificate on the first
// visit (on_demand_tls asks the API first). A domain follows its environment's live deployment.

const PREFIX = 'domain-';
/** A verified domain that still has no certificate after this long is marked FAILED. */
const ISSUE_GIVE_UP_MS = 60 * 60 * 1000;
const HTTPS_CHECK_TIMEOUT_MS = 10_000;

export const containerName = (projectId: number, environmentId: number, deploymentId: number) =>
  `dc-p${projectId}-e${environmentId}-d${deploymentId}`;

/** The Caddy file for one domain, or null when it has nothing to serve yet. */
export function domainSite(domain: {
  hostname: string;
  redirectTo: string | null;
  userId: number;
  projectId: number;
  environmentId: number | null;
  liveDeploymentId: number | null;
}): string | null {
  // Hostnames were checked by the API; checked again, since they go into a config file.
  const safe = (host: string) => /^[a-z0-9.-]+$/.test(host);
  if (!safe(domain.hostname) || (domain.redirectTo && !safe(domain.redirectTo))) return null;

  let handler: string;
  if (domain.redirectTo) {
    handler = `\tredir https://${domain.redirectTo}{uri} permanent`;
  } else if (domain.environmentId && domain.liveDeploymentId) {
    const upstream = containerName(domain.projectId, domain.environmentId, domain.liveDeploymentId);
    handler = `\treverse_proxy ${upstream}:${SITE_PORT}`;
  } else {
    return null;
  }
  return `# Written by the build worker. Do not edit.\n${domain.hostname} {\n\ttls {\n\t\ton_demand\n\t}\n${meterLine(domain.userId, domain.projectId)}${handler}\n}\n`;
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

/** Writes the file of every servable domain, removes the rest, and reloads Caddy on a change. */
export async function syncDomainRoutes(run: Run): Promise<boolean> {
  const domains = await prisma.domain.findMany({
    where: { sslStatus: { in: ['VERIFIED', 'ACTIVE'] }, project: { status: 'ACTIVE' } },
    select: {
      id: true,
      hostname: true,
      redirectTo: true,
      projectId: true,
      environmentId: true,
      project: { select: { userId: true } },
      environment: {
        select: { currentDeploymentId: true, currentDeployment: { select: { status: true } } },
      },
    },
  });

  const wanted = new Map<string, string>();
  for (const d of domains) {
    const live =
      d.environment?.currentDeployment?.status === 'SUCCESS'
        ? d.environment.currentDeploymentId
        : null;
    const site = domainSite({ ...d, userId: d.project.userId, liveDeploymentId: live });
    if (site) wanted.set(`${PREFIX}${d.id}.caddy`, site);
  }

  const dir = config.CADDY_SITES_DIR;
  await mkdir(dir, { recursive: true });
  let changed = false;
  for (const name of await readdir(dir)) {
    if (name.startsWith(PREFIX) && name.endsWith('.caddy') && !wanted.has(name)) {
      await rm(join(dir, name), { force: true });
      changed = true;
    }
  }
  for (const [name, content] of wanted) {
    const file = join(dir, name);
    if ((await readFile(file, 'utf8').catch(() => null)) === content) continue;
    await writeFile(`${file}.tmp`, content);
    await rename(`${file}.tmp`, file);
    changed = true;
  }
  if (changed) await reload(run);
  return changed;
}

/** VERIFIED → ACTIVE once the hostname answers over HTTPS; FAILED if it never does. */
export async function checkCertificates(now = Date.now()): Promise<void> {
  const domains = await prisma.domain.findMany({
    where: { sslStatus: 'VERIFIED' },
    select: { id: true, hostname: true, verifiedAt: true },
  });
  for (const domain of domains) {
    try {
      // Any answer means the TLS handshake, and so the certificate, worked.
      await fetch(`https://${domain.hostname}/`, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(HTTPS_CHECK_TIMEOUT_MS),
      });
      await prisma.domain.update({ where: { id: domain.id }, data: { sslStatus: 'ACTIVE' } });
      logger.info(`SSL active for ${domain.hostname}`);
    } catch {
      const since = domain.verifiedAt?.getTime() ?? now;
      if (now - since > ISSUE_GIVE_UP_MS) {
        await prisma.domain.update({ where: { id: domain.id }, data: { sslStatus: 'FAILED' } });
        logger.warn(`No certificate for ${domain.hostname} after an hour: marked FAILED`);
      }
    }
  }
}

/** Every minute, each on its own: one that fails does not hold up the others. */
export function startDomainSync(run: Run): () => void {
  const jobs = {
    'Site addresses': () => syncSiteAddresses(run),
    'Custom domains': () => syncDomainRoutes(run),
    'Deleted projects': () => removeDeleted(run),
    Certificates: () => checkCertificates(),
  };
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    for (const [name, job] of Object.entries(jobs)) {
      await job().catch((error: Error) => logger.error(`${name} not synced: ${error.message}`));
    }
    busy = false;
  };
  void tick();
  const timer = setInterval(() => void tick(), 60_000);
  return () => clearInterval(timer);
}

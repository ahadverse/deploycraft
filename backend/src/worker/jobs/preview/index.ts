import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prisma } from '@/core/db';
import { isBackend } from '@/core/frameworks';
import { logger } from '@/core/logger';
import type { Run } from '@/worker/core';

// A picture of each live site's first screen, for the Projects page. The page is a user's code,
// so the browser runs in a container of its own, with no more rights than the site itself.

const IMAGE = 'deploycraft-screenshot:1';
const DOCKERFILE = `FROM alpine:3.22
RUN apk add --no-cache chromium font-noto font-noto-bengali font-noto-emoji && adduser -D shot
USER shot
WORKDIR /home/shot
ENTRYPOINT ["chromium-browser", "--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--disable-background-networking", "--hide-scrollbars", "--window-size=1280,800"]
`;
const EVERY_MS = 20_000;
const TIMEOUT_MS = 60_000;
/** Two minutes: the first visits of a new site may wait for its certificate. */
const MAX_TRIES = 6;
const MAX_BYTES = 2_000_000;

/** Builds the browser's image, once per server. */
async function prepare(dir: string, run: Run) {
  const found = await run('docker', ['image', 'inspect', '--format', 'ok', IMAGE]).then(
    () => true,
    () => false,
  );
  if (found) return;
  await writeFile(join(dir, 'Dockerfile'), DOCKERFILE);
  await run('docker', ['build', '--quiet', '--tag', IMAGE, dir]);
}

/** Whether the address opens a page. An API that answers JSON or an error has nothing to show. */
async function isPage(url: string): Promise<boolean> {
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  await response.body?.cancel();
  const { status, headers } = response;
  return (
    (status >= 300 && status < 400) ||
    (status === 200 && (headers.get('content-type') ?? '').includes('text/html'))
  );
}

async function takePicture(url: string, name: string, run: Run): Promise<Uint8Array<ArrayBuffer>> {
  const dir = await mkdtemp(join(tmpdir(), 'deploycraft-preview-'));
  const remove = () => run('docker', ['rm', '--force', name]).catch(() => {});
  try {
    await prepare(dir, run);
    await remove();
    // Not on the apps network: the page reaches the internet, and no other site's container.
    await run(
      'docker',
      [
        'run',
        '--name',
        name,
        '--memory',
        '768m',
        '--cpus',
        '1',
        '--pids-limit',
        '256',
        '--cap-drop',
        'ALL',
        '--security-opt',
        'no-new-privileges:true',
        IMAGE,
        // Lets the first animations finish, without waiting that long.
        '--virtual-time-budget=8000',
        '--screenshot=/home/shot/shot.webp',
        url,
      ],
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    await run('docker', ['cp', `${name}:/home/shot/shot.webp`, join(dir, 'shot.webp')]);
    const image = new Uint8Array(await readFile(join(dir, 'shot.webp')));
    if (image.length === 0 || image.length > MAX_BYTES) throw new Error(`${image.length} bytes`);
    return image;
  } finally {
    await remove();
    await rm(dir, { recursive: true, force: true });
  }
}

/** By deployment. A site that cannot be pictured is not opened again until its next deployment. */
const tries = new Map<number, number>();

/** Takes the pictures that are missing or show an older deployment. */
export async function syncPreviews(run: Run): Promise<void> {
  const live = await prisma.environment.findMany({
    where: {
      name: 'production',
      currentDeployment: { status: 'SUCCESS' },
      project: { status: 'ACTIVE' },
    },
    select: {
      currentDeployment: { select: { id: true, url: true } },
      project: {
        select: { id: true, framework: true, preview: { select: { deploymentId: true } } },
      },
    },
  });
  for (const { currentDeployment, project } of live) {
    if (!currentDeployment?.url || isBackend(project.framework)) continue;
    const { id: deploymentId, url } = currentDeployment;
    const tried = tries.get(deploymentId) ?? 0;
    if (project.preview?.deploymentId === deploymentId || tried >= MAX_TRIES) continue;
    tries.set(deploymentId, tried + 1);
    try {
      if (!(await isPage(url))) {
        tries.set(deploymentId, MAX_TRIES);
        continue;
      }
      const image = await takePicture(url, `dc-shot-${deploymentId}`, run);
      const data = { deploymentId, image, takenAt: new Date() };
      await prisma.projectPreview.upsert({
        where: { projectId: project.id },
        create: { projectId: project.id, ...data },
        update: data,
      });
    } catch (error) {
      logger.warn(`No picture of ${url} yet: ${(error as Error).message}`);
    }
  }
}

export function startPreviews(run: Run): () => void {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    await syncPreviews(run).catch((error: Error) =>
      logger.error(`Site pictures not synced: ${error.message}`),
    );
    busy = false;
  };
  void tick();
  const timer = setInterval(() => void tick(), EVERY_MS);
  return () => clearInterval(timer);
}

import { config } from '@/core/config';
import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import {
  deleteFromRegistry,
  idsIn,
  registryProjects,
  removeRoutes,
  routedEnvironments,
  type Run,
} from '@/worker/core';

const missing = async (ids: number[], find: (ids: number[]) => Promise<{ id: number }[]>) => {
  const asked = [...new Set(ids)];
  if (asked.length === 0) return new Set<number>();
  const kept = new Set((await find(asked)).map((row) => row.id));
  return new Set(asked.filter((id) => !kept.has(id)));
};

async function pruneCache(projectIds: number[], run: Run) {
  const prune = (filter: string) =>
    run('docker', ['buildx', 'prune', '--all', '--force', '--filter', filter]);
  for (const id of projectIds) await prune(`description~=project-${id}-`);
  // The copies of the sources and the build records carry no project name, so all of them go.
  // Neither slows the next build down: the layers of other projects stay.
  await prune('type=source.local');
  await run('docker', ['buildx', 'history', 'rm', '--all']);
}

/**
 * Takes away what a deleted project or environment left on the server: its addresses, its
 * containers, its images and its build cache. The rows are already gone, so this compares what is on the server
 * with the database, and a round that fails is made up for by the next one.
 */
export async function removeDeleted(run: Run): Promise<void> {
  const list = async (...args: string[]) => {
    const lines: string[] = [];
    await run('docker', args, { onLine: (line) => lines.push(line) });
    return lines;
  };
  const containers = (
    await list('ps', '--all', '--filter', 'label=deploycraft.environment', '--format', '{{.Names}}')
  ).flatMap((name) => {
    const [, project, environment] = /^dc-p(\d+)-e(\d+)-d\d+$/.exec(name) ?? [];
    return project
      ? [{ name, projectId: Number(project), environmentId: Number(environment) }]
      : [];
  });
  const prefix = `${config.REGISTRY_URL}/project-`;
  const images = (await list('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}')).flatMap(
    (name) => {
      const id = name.startsWith(prefix) && /^(\d+):\d+$/.exec(name.slice(prefix.length))?.[1];
      return id ? [{ name, projectId: Number(id) }] : [];
    },
  );
  // A project whose builds all failed has only this. The names come from planBuild.
  const cached = idsIn(
    await list('buildx', 'du', '--format', '{{.Description}}'),
    /\bproject-(\d+)-(?:install|build|site)\b/,
  );
  const [stored, routes] = await Promise.all([registryProjects(run), routedEnvironments()]);

  // Asked last: whatever is on the server had its row before it was listed.
  const [projects, environments] = await Promise.all([
    missing(
      [...containers, ...images].map((item) => item.projectId).concat(cached, stored),
      (ids) => prisma.project.findMany({ where: { id: { in: ids } }, select: { id: true } }),
    ),
    missing(containers.map((item) => item.environmentId).concat(routes), (ids) =>
      prisma.environment.findMany({ where: { id: { in: ids } }, select: { id: true } }),
    ),
  ]);

  const oldRoutes = routes.filter((id) => environments.has(id));
  if (oldRoutes.length > 0) await removeRoutes(oldRoutes, run);
  const oldContainers = containers.filter(
    (item) => environments.has(item.environmentId) || projects.has(item.projectId),
  );
  if (oldContainers.length > 0) {
    await run('docker', ['rm', '--force', '--volumes', ...oldContainers.map((item) => item.name)]);
  }
  const oldImages = images.filter((item) => projects.has(item.projectId));
  if (oldImages.length > 0) {
    await run('docker', ['image', 'rm', '--force', ...oldImages.map((item) => item.name)]);
  }
  const oldStored = stored.filter((id) => projects.has(id));
  if (oldStored.length > 0) await deleteFromRegistry(oldStored, run);
  // After the images, which hold on to their layers.
  const oldCaches = [...projects].filter((id) => cached.includes(id));
  if (oldCaches.length > 0) await pruneCache(oldCaches, run);

  if (
    oldRoutes.length +
      oldContainers.length +
      oldImages.length +
      oldStored.length +
      oldCaches.length >
    0
  ) {
    logger.info(
      `Removed after a delete: ${oldRoutes.length} addresses, ${oldContainers.length} containers, ${oldImages.length + oldStored.length} images, ${oldCaches.length} build caches`,
    );
  }
}

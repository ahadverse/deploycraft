import { prisma } from '@/core/db';
import { moveRoutes, siteHost, siteUrl, type Run } from '@/worker/core';

/** Moves the live sites of projects whose address was changed in the settings. */
export async function syncSiteAddresses(run: Run): Promise<void> {
  const environments = await prisma.environment.findMany({
    where: { currentDeploymentId: { not: null } },
    select: {
      id: true,
      name: true,
      currentDeploymentId: true,
      project: { select: { id: true, userId: true, slug: true } },
    },
  });
  const sites = new Map(
    environments.map(({ id, name, project }) => [
      id,
      { host: siteHost(project.slug, name), userId: project.userId, projectId: project.id },
    ]),
  );
  const moved = await moveRoutes(sites, run);
  for (const { id, currentDeploymentId } of environments) {
    if (!moved.includes(id)) continue;
    await prisma.deployment.updateMany({
      where: { id: currentDeploymentId! },
      data: { url: siteUrl(sites.get(id)!.host) },
    });
  }
}

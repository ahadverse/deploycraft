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
      project: { select: { slug: true } },
    },
  });
  const hosts = new Map(environments.map((e) => [e.id, siteHost(e.project.slug, e.name)]));
  const moved = await moveRoutes(hosts, run);
  for (const { id, currentDeploymentId } of environments) {
    if (!moved.includes(id)) continue;
    await prisma.deployment.updateMany({
      where: { id: currentDeploymentId! },
      data: { url: siteUrl(hosts.get(id)!) },
    });
  }
}

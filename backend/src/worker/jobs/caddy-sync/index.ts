import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import {
  caddyRoutingEnabled,
  deploymentUrl,
  ensureDeploymentGateway,
  getUserNetworkName,
  prepareBuildEnv,
  removeStaleCaddyRoutes,
  switchCaddyRoute,
} from '@/worker/core';

/** Rebuild the in-memory Caddy routes from the durable environment pointers. */
export async function reconcileCaddyRoutes(): Promise<void> {
  if (!caddyRoutingEnabled()) return;
  const environments = await prisma.environment.findMany({
    select: {
      id: true,
      currentDeploymentId: true,
      currentDeployment: {
        select: {
          id: true,
          status: true,
          imageRef: true,
          projectId: true,
          project: { select: { userId: true, slug: true } },
          environment: { select: { envVars: true } },
        },
      },
    },
  });
  const activeEnvironmentIds = new Set(
    environments
      .filter((environment) => environment.currentDeploymentId !== null)
      .map((environment) => environment.id),
  );

  for (const environment of environments) {
    const deployment = environment.currentDeployment;
    if (!deployment || deployment.status !== 'SUCCESS' || !deployment.imageRef) continue;
    try {
      const { env } = prepareBuildEnv(deployment.environment.envVars);
      const port = Number(env.PORT ?? '3000');
      if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
      const gatewayName = await ensureDeploymentGateway({
        deploymentId: deployment.id,
        userNetwork: getUserNetworkName(deployment.project.userId),
        projectSlug: deployment.project.slug,
        environmentId: environment.id,
        port,
      });
      if (!gatewayName) continue;
      await switchCaddyRoute(environment.id, deployment.project.slug, deployment.id);
      await prisma.deployment.update({
        where: { id: deployment.id },
        data: { url: deploymentUrl(deployment.project.slug, environment.id) },
      });
    } catch (error) {
      logger.error(
        {
          deploymentId: deployment.id,
          error: error instanceof Error ? error.message : String(error),
        },
        'Could not restore Caddy route for active deployment',
      );
    }
  }
  await removeStaleCaddyRoutes(activeEnvironmentIds);
}

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { prisma } from '@/core/db';
import { logger } from '@/core/logger';
import {
  caddyRoutingEnabled,
  deploymentUrl,
  ensureUserNetwork,
  ensureDeploymentGateway,
  getDeploymentContainerName,
  getSandboxRunArgs,
  removeCaddyRoute,
  switchCaddyRoute,
} from '@/worker/core';

const execFileAsync = promisify(execFile);
const HEALTH_CHECK_TIMEOUT_MS = 90_000;
const HEALTH_POLL_INTERVAL_MS = 3_000;

function dockerEnvironment(values: Record<string, string>): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    DOCKER_HOST: process.env.DOCKER_HOST,
    DOCKER_TLS_VERIFY: process.env.DOCKER_TLS_VERIFY,
    DOCKER_CERT_PATH: process.env.DOCKER_CERT_PATH,
    DOCKER_CONFIG: process.env.DOCKER_CONFIG,
    ...values,
  };
}

async function docker(args: string[], env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const { stdout } = await execFileAsync('docker', args, {
    env,
    maxBuffer: 4 * 1024 * 1024,
  });
  return stdout.trim();
}

async function removeContainer(name: string): Promise<void> {
  try {
    await docker(['rm', '--force', name]);
  } catch {
    // Removing an absent container is the desired end state.
  }
}

async function containerHealth(name: string): Promise<string | undefined> {
  try {
    const result = await docker(['inspect', '--format', '{{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}', name]);
    return result;
  } catch {
    return undefined;
  }
}

async function waitUntilHealthy(name: string, deploymentId: number): Promise<void> {
  const deadline = Date.now() + HEALTH_CHECK_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const health = await containerHealth(name);
    if (health === 'healthy') return;
    if (health === 'unhealthy' || health === 'missing' || health === undefined) {
      throw new Error(`Deployment container health check failed (${health ?? 'container unavailable'})`);
    }
    await new Promise((resolve) => setTimeout(resolve, HEALTH_POLL_INTERVAL_MS));
  }
  throw new Error(`Deployment ${deploymentId} did not become healthy within 90 seconds`);
}

async function createStep(deploymentId: number, name: 'START' | 'HEALTH_CHECK' | 'TRAFFIC_SWITCH') {
  return prisma.deploymentStep.create({
    data: { deploymentId, name, status: 'RUNNING', startedAt: new Date() },
    select: { id: true },
  });
}

async function finishStep(stepId: number, status: 'SUCCESS' | 'FAILED') {
  await prisma.deploymentStep.update({
    where: { id: stepId },
    data: { status, finishedAt: new Date() },
  });
}

/** Start, health-check, then atomically select a healthy deployment for traffic. */
export async function runDeploymentContainer(input: {
  deploymentId: number;
  projectId: number;
  userId: number;
  environmentId: number;
  projectSlug: string;
  imageRef: string;
  environment: Record<string, string>;
}): Promise<void> {
  const { deploymentId, projectId, userId, environmentId, projectSlug, imageRef, environment } = input;
  const reservedKeys = Object.keys(environment).filter(
    (key) => ['PATH', 'HOME', 'TMPDIR'].includes(key) || key.startsWith('DOCKER_'),
  );
  if (reservedKeys.length > 0) {
    throw new Error(`Deployment environment uses reserved key: ${reservedKeys[0]}`);
  }
  const name = getDeploymentContainerName(deploymentId);
  const network = await ensureUserNetwork(userId);
  const portValue = environment.PORT ?? '3000';
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Deployment PORT must be a valid TCP port');
  }

  const existingHealth = await containerHealth(name);
  if (existingHealth !== 'healthy') {
    if (existingHealth !== undefined) await removeContainer(name);
    const startStep = await createStep(deploymentId, 'START');
    try {
      const healthCommand = `node -e "fetch('http://127.0.0.1:${port}/').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"`;
      const args = [
        'run',
        '--detach',
        '--name',
        name,
        '--restart',
        'unless-stopped',
        '--label',
        `com.deploycraft.project-id=${projectId}`,
        '--label',
        `com.deploycraft.deployment-id=${deploymentId}`,
        '--health-cmd',
        healthCommand,
        '--health-interval',
        '5s',
        '--health-timeout',
        '3s',
        '--health-retries',
        '12',
        '--health-start-period',
        '15s',
        ...getSandboxRunArgs(userId),
      ];
      const runtimeEnvironment = { ...environment, PORT: String(port), HOME: '/tmp' };
      for (const key of Object.keys(runtimeEnvironment)) args.push('--env', key);
      args.push(imageRef);

      await docker(args, dockerEnvironment(runtimeEnvironment));
      await finishStep(startStep.id, 'SUCCESS');
    } catch (error) {
      await finishStep(startStep.id, 'FAILED');
      await removeContainer(name);
      throw error;
    }

    const healthStep = await createStep(deploymentId, 'HEALTH_CHECK');
    try {
      await waitUntilHealthy(name, deploymentId);
      await finishStep(healthStep.id, 'SUCCESS');
    } catch (error) {
      await finishStep(healthStep.id, 'FAILED');
      await removeContainer(name);
      throw error;
    }
  }

  if (caddyRoutingEnabled()) {
    const gatewayName = await ensureDeploymentGateway({
      deploymentId,
      userNetwork: network,
      projectSlug,
      environmentId,
      port,
    });
    await chooseTraffic(deploymentId, name, gatewayName, projectSlug);
  } else {
    await chooseTraffic(deploymentId, name, undefined, projectSlug);
  }
}

async function chooseTraffic(
  deploymentId: number,
  containerName: string,
  gatewayName: string | undefined,
  projectSlug: string,
): Promise<void> {
  const step = await createStep(deploymentId, 'TRAFFIC_SWITCH');
  let keepCandidate = false;
  try {
    const deployment = await prisma.deployment.findUnique({
      where: { id: deploymentId },
      select: {
        environmentId: true,
        environment: { select: { currentDeploymentId: true } },
      },
    });
    if (!deployment) throw new Error(`Deployment ${deploymentId} was not found`);

    let caddySwitched = false;
    if (gatewayName) {
      keepCandidate = true;
      await switchCaddyRoute(deployment.environmentId, projectSlug, deploymentId);
      caddySwitched = true;
    }

    try {
      await prisma.$transaction([
        prisma.environment.update({
          where: { id: deployment.environmentId },
          data: { currentDeploymentId: deploymentId, status: 'HEALTHY' },
        }),
        prisma.deployment.update({
          where: { id: deploymentId },
          data: {
            status: 'SUCCESS',
            finishedAt: new Date(),
            url: caddySwitched ? deploymentUrl(projectSlug, deployment.environmentId) : null,
          },
        }),
        prisma.deploymentStep.update({
          where: { id: step.id },
          data: { status: 'SUCCESS', finishedAt: new Date() },
        }),
      ]);
    } catch (error) {
      if (caddySwitched) {
        const previousId = deployment.environment.currentDeploymentId;
        try {
          if (previousId) await switchCaddyRoute(deployment.environmentId, projectSlug, previousId);
          else await removeCaddyRoute(deployment.environmentId);
          keepCandidate = false;
        } catch (rollbackError) {
          logger.error(
            { deploymentId, error: rollbackError instanceof Error ? rollbackError.message : String(rollbackError) },
            'Caddy route rollback failed; keeping candidate alive to preserve traffic',
          );
        }
      }
      throw error;
    }
    logger.info({ deploymentId, containerName }, 'Healthy deployment selected for traffic');
  } catch (error) {
    await finishStep(step.id, 'FAILED');
    if (!keepCandidate) await removeContainer(containerName);
    throw error;
  }
}

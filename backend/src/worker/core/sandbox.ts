import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Runtime sandbox defaults for customer containers. T23's container runner
 * should apply these arguments to every launched deployment.
 */
export const SANDBOX_LIMITS = Object.freeze({
  cpuCount: 1,
  memory: '512m',
  pids: 128,
  uid: 10001,
  gid: 10001,
});

export function getUserNetworkName(userId: number): string {
  if (!Number.isSafeInteger(userId) || userId < 1) {
    throw new Error('Sandbox user ID must be a positive integer');
  }
  return `deploycraft-user-${userId}`;
}

/** Create an egress-enabled bridge isolated from other users' bridge networks. */
export async function ensureUserNetwork(userId: number): Promise<string> {
  const name = getUserNetworkName(userId);
  try {
    await inspectUserNetwork(name, userId);
    return name;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT' && !isDockerNotFound(error)) throw error;
  }

  try {
    await execFileAsync(
      'docker',
      [
        'network',
        'create',
        '--driver',
        'bridge',
        '--label',
        `com.deploycraft.owner-id=${userId}`,
        '--label',
        'com.deploycraft.managed=true',
        name,
      ],
      { maxBuffer: 1024 * 1024 },
    );
  } catch (error) {
    // Concurrent deployment jobs can race to provision the same user network.
    if (!isDockerNameConflict(error)) throw error;
    await inspectUserNetwork(name, userId);
  }
  return name;
}

async function inspectUserNetwork(name: string, userId: number): Promise<void> {
  const { stdout } = await execFileAsync('docker', ['network', 'inspect', name], {
    maxBuffer: 1024 * 1024,
  });
  const [network] = JSON.parse(stdout) as Array<{
    Driver?: string;
    Internal?: boolean;
    Labels?: Record<string, string>;
  }>;
  if (
    network?.Driver !== 'bridge' ||
    network.Internal !== false ||
    network.Labels?.['com.deploycraft.owner-id'] !== String(userId)
  ) {
    throw new Error(`Existing sandbox network ${name} has unexpected settings`);
  }
}

function isDockerNotFound(error: unknown): boolean {
  return error instanceof Error && /network .* not found/i.test(error.message);
}

function isDockerNameConflict(error: unknown): boolean {
  return error instanceof Error && /already exists|name conflicts/i.test(error.message);
}

/** Docker CLI flags for an isolated, non-root deployment container. */
export function getSandboxRunArgs(userId: number): string[] {
  return [
    '--user',
    `${SANDBOX_LIMITS.uid}:${SANDBOX_LIMITS.gid}`,
    '--cpus',
    String(SANDBOX_LIMITS.cpuCount),
    '--memory',
    SANDBOX_LIMITS.memory,
    '--memory-swap',
    SANDBOX_LIMITS.memory,
    '--pids-limit',
    String(SANDBOX_LIMITS.pids),
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges:true',
    '--read-only',
    '--tmpfs',
    '/tmp:rw,noexec,nosuid,size=64m',
    '--network',
    getUserNetworkName(userId),
  ];
}

export function getDeploymentContainerName(deploymentId: number): string {
  if (!Number.isSafeInteger(deploymentId) || deploymentId < 1) {
    throw new Error('Deployment ID must be a positive integer');
  }
  return `deploycraft-deployment-${deploymentId}`;
}

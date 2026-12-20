import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import { prisma } from '@/core/db';
import { config } from '@/core/config';
import { logger } from '@/core/logger';
import { prepareBuildEnv } from '@/worker/core';

const LOKI_BATCH_SIZE = 100;
const MAX_PENDING_LINES = 2_000;
const SCAN_INTERVAL_MS = 10_000;

interface RuntimeLog {
  timestamp: string;
  line: string;
}

interface Collector {
  child: ChildProcess;
  timer: NodeJS.Timeout;
  pending: RuntimeLog[];
  flush: () => Promise<void>;
}

const collectors = new Map<number, Collector>();
let scanTimer: NodeJS.Timeout | undefined;
let scanRunning = false;

function dockerEnvironment(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    DOCKER_HOST: process.env.DOCKER_HOST,
    DOCKER_TLS_VERIFY: process.env.DOCKER_TLS_VERIFY,
    DOCKER_CERT_PATH: process.env.DOCKER_CERT_PATH,
    DOCKER_CONFIG: process.env.DOCKER_CONFIG,
  };
}

function toNanoseconds(timestamp: string): string {
  const milliseconds = Date.parse(timestamp);
  return String(BigInt(Number.isFinite(milliseconds) ? milliseconds : Date.now()) * 1_000_000n);
}

function parseDockerLine(raw: string): RuntimeLog {
  const match = /^(\d{4}-\d\d-\d\dT\S+)\s(.*)$/.exec(raw);
  if (match?.[1] !== undefined && match?.[2] !== undefined) {
    return { timestamp: match[1], line: match[2] };
  }

  return { timestamp: new Date().toISOString(), line: raw };
}

async function pushToLoki(
  deploymentId: number,
  projectId: number,
  logs: RuntimeLog[],
): Promise<void> {
  if (logs.length === 0) return;
  const response = await fetch(`${config.LOKI_URL.replace(/\/$/, '')}/loki/api/v1/push`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      streams: [
        {
          stream: { service: 'deploycraft-app' },
          values: logs.map((entry) => [
            toNanoseconds(entry.timestamp),
            `deployment_id=${deploymentId} project_id=${projectId} ${entry.line}`,
          ]),
        },
      ],
    }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Loki returned HTTP ${response.status}`);
}

function startCollector(
  deploymentId: number,
  projectId: number,
  name: string,
  mask: (line: string) => string,
) {
  const child = spawn('docker', ['logs', '--follow', '--timestamps', name], {
    env: dockerEnvironment(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const pending: RuntimeLog[] = [];
  let flushing = false;
  let collector: Collector;

  const flush = async () => {
    if (flushing || pending.length === 0) return;
    flushing = true;
    try {
      while (pending.length > 0) {
        const batch = pending.slice(0, LOKI_BATCH_SIZE);
        await pushToLoki(deploymentId, projectId, batch);
        pending.splice(0, batch.length);
      }
    } catch (error) {
      logger.warn(
        { deploymentId, error: error instanceof Error ? error.message : String(error) },
        'Could not push runtime logs to Loki',
      );
    } finally {
      flushing = false;
    }
  };

  collector = {
    child,
    pending,
    flush,
    timer: setInterval(() => void flush(), 1_000),
  };
  collector.timer.unref();
  collectors.set(deploymentId, collector);

  if (child.stdout) {
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('line', (raw) => {
      const entry = parseDockerLine(raw);
      pending.push({ ...entry, line: mask(entry.line) });
      if (pending.length > MAX_PENDING_LINES) pending.splice(0, pending.length - MAX_PENDING_LINES);
      if (pending.length >= LOKI_BATCH_SIZE) void flush();
    });
  }
  if (child.stderr) {
    const errors = createInterface({ input: child.stderr, crlfDelay: Infinity });
    errors.on('line', (line) =>
      logger.warn({ deploymentId, line: mask(line) }, 'Docker log stream error'),
    );
  }
  child.on('error', (error) =>
    logger.warn({ deploymentId, error: error.message }, 'Runtime log stream stopped'),
  );
  child.on('close', () => {
    clearInterval(collector.timer);
    void collector.flush().finally(() => collectors.delete(deploymentId));
  });
}

async function reconcileCollectors(): Promise<void> {
  if (scanRunning) return;
  scanRunning = true;
  try {
    const environments = await prisma.environment.findMany({
      where: { currentDeploymentId: { not: null } },
      select: {
        currentDeployment: {
          select: {
            id: true,
            projectId: true,
            environment: { select: { envVars: true } },
          },
        },
      },
    });
    for (const { currentDeployment } of environments) {
      if (!currentDeployment || collectors.has(currentDeployment.id)) continue;
      const { mask } = prepareBuildEnv(currentDeployment.environment.envVars);
      startCollector(
        currentDeployment.id,
        currentDeployment.projectId,
        `deploycraft-deployment-${currentDeployment.id}`,
        mask,
      );
    }
  } catch (error) {
    logger.warn(
      { error: error instanceof Error ? error.message : String(error) },
      'Runtime log reconciliation failed',
    );
  } finally {
    scanRunning = false;
  }
}

export function startRuntimeLogWorker(): void {
  void reconcileCollectors();
  scanTimer = setInterval(() => void reconcileCollectors(), SCAN_INTERVAL_MS);
  scanTimer.unref();
}

export async function stopRuntimeLogWorker(): Promise<void> {
  if (scanTimer) clearInterval(scanTimer);
  const active = [...collectors.values()];
  for (const collector of active) {
    clearInterval(collector.timer);
    collector.child.kill('SIGTERM');
    await collector.flush();
  }
  collectors.clear();
}

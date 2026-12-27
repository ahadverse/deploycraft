import { get } from 'node:http';
import { prisma } from '@/core/db';
import { addUsage, type LiveUsage } from '@/core/usage';

// CPU and memory of the users' containers. Asked from Docker itself: `docker stats` rounds.

const DOCKER_SOCKET =
  process.platform === 'win32' ? '//./pipe/docker_engine' : '/var/run/docker.sock';
const MB = 1024 * 1024;

export interface Sample {
  id: string;
  projectId: number;
  createdAt: number;
  /** When it was measured, in ms. */
  at: number;
  /** CPU time since the container started. */
  cpuNs: number;
  memoryBytes: number;
}

const ask = <T>(path: string): Promise<T> =>
  new Promise((resolve, reject) => {
    const request = get({ socketPath: DOCKER_SOCKET, path, timeout: 10_000 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (part: string) => (body += part));
      response.on('error', reject);
      response.on('end', () => {
        if (response.statusCode === 200) resolve(JSON.parse(body) as T);
        else reject(new Error(`Docker answered ${response.statusCode}`));
      });
    });
    request.on('timeout', () => request.destroy(new Error('Docker did not answer')));
    request.on('error', reject);
  });

/** Every running container of a project (they carry the label `project_id`). */
export async function sampleContainers(): Promise<Sample[]> {
  const filters = encodeURIComponent(JSON.stringify({ label: ['project_id'] }));
  const containers = await ask<{ Id: string; Created: number; Labels: { project_id: string } }[]>(
    `/containers/json?filters=${filters}`,
  );
  const samples = await Promise.allSettled(
    containers.map(async ({ Id, Created, Labels }): Promise<Sample> => {
      const { cpu_stats, memory_stats } = await ask<{
        cpu_stats: { cpu_usage: { total_usage: number } };
        memory_stats: { usage: number; stats: { inactive_file?: number } };
      }>(`/containers/${Id}/stats?stream=false&one-shot=true`);
      return {
        id: Id,
        projectId: Number(Labels.project_id),
        createdAt: Created * 1000,
        at: Date.now(),
        cpuNs: cpu_stats.cpu_usage.total_usage,
        // Files the system keeps in memory only while there is room are not the app's.
        memoryBytes: memory_stats.usage - (memory_stats.stats.inactive_file ?? 0),
      };
    }),
  );
  // One that stopped in between has nothing to say.
  return samples.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
}

const startedAt = Date.now();
const last = new Map<string, Sample>();
/** Remembered, because a deleted project's container runs until the worker removes it. */
const owners = new Map<number, number>();

/** CPU time and seconds since the container was last measured. */
function sinceLast(sample: Sample) {
  const before = last.get(sample.id);
  if (before) {
    // Restarted: the count began again.
    const cpuNs = sample.cpuNs >= before.cpuNs ? sample.cpuNs - before.cpuNs : sample.cpuNs;
    return { cpuNs, ms: sample.at - before.at };
  }
  // An older container was measured by the worker that ran before this one.
  if (sample.createdAt < startedAt) return { cpuNs: 0, ms: 0 };
  return { cpuNs: sample.cpuNs, ms: sample.at - sample.createdAt };
}

export async function syncContainers(
  sample: () => Promise<Sample[]>,
  publish: (projectId: number, usage: LiveUsage) => Promise<unknown>,
): Promise<void> {
  const samples = await sample();
  const projects = new Map<number, { cpuSeconds: number; cpuPercent: number; memoryMb: number }>();
  for (const s of samples) {
    const { cpuNs, ms } = sinceLast(s);
    const total = projects.get(s.projectId) ?? { cpuSeconds: 0, cpuPercent: 0, memoryMb: 0 };
    total.cpuSeconds += cpuNs / 1e9;
    total.cpuPercent += ms > 0 ? cpuNs / 1e4 / ms : 0;
    total.memoryMb += s.memoryBytes / MB;
    projects.set(s.projectId, total);
  }

  const unknown = [...projects.keys()].filter((id) => !owners.has(id));
  if (unknown.length > 0) {
    const rows = await prisma.project.findMany({
      where: { id: { in: unknown } },
      select: { id: true, userId: true },
    });
    for (const { id, userId } of rows) owners.set(id, userId);
  }

  await prisma.$transaction(
    [...projects].flatMap(([projectId, { cpuSeconds, memoryMb }]) => {
      const userId = owners.get(projectId);
      return userId ? [addUsage({ userId, projectId, at: new Date(), cpuSeconds, memoryMb })] : [];
    }),
  );
  last.clear();
  for (const s of samples) last.set(s.id, s);
  for (const [id, { cpuPercent, memoryMb }] of projects)
    await publish(id, { cpuPercent, memoryMb });
}

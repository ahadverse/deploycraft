import { appendFile, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  $executeRaw: vi.fn(),
  $transaction: vi.fn(),
  project: { findMany: vi.fn() },
  usageDaily: { aggregate: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db }));

const { accountUsage, planLimitReached } = await import('@/core/usage');
const { countVisits, syncVisits } = await import('@/worker/jobs/usage/visits');
const { syncContainers } = await import('@/worker/jobs/usage/containers');

const HOUR = Date.UTC(2026, 11, 27, 14);
const visit = (site: string, minute: number, status: number, size: number) =>
  `${JSON.stringify({
    ts: (HOUR + minute * 60_000) / 1000,
    logger: `http.log.access.${site}`,
    duration: 0.01,
    size,
    status,
  })}\n`;

/** The values given to each raw statement: visits and usage rows. */
const written = () => db.$executeRaw.mock.calls.map(([, ...values]) => values as unknown[]);

beforeEach(() => vi.resetAllMocks());

describe('visits from Caddy’s log', () => {
  let dir: string;
  beforeAll(async () => void (dir = await mkdtemp(join(tmpdir(), 'visits-'))));
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it('adds them up by project and hour', () => {
    const lines =
      visit('u7-p3', 1, 200, 100) +
      visit('u7-p3', 2, 404, 20) +
      visit('u7-p3', 61, 502, 5) +
      visit('u8-p4', 1, 301, 1) +
      'not a log line\n' +
      visit('log0', 1, 200, 999);
    expect(countVisits(lines)).toEqual([
      {
        userId: 7,
        projectId: 3,
        hour: new Date(HOUR),
        requests: 2,
        s2xx: 1,
        s4xx: 1,
        s5xx: 0,
        bytes: 120,
      },
      {
        userId: 7,
        projectId: 3,
        hour: new Date(HOUR + 3_600_000),
        requests: 1,
        s2xx: 0,
        s4xx: 0,
        s5xx: 1,
        bytes: 5,
      },
      {
        userId: 8,
        projectId: 4,
        hour: new Date(HOUR),
        requests: 1,
        s2xx: 0,
        s4xx: 0,
        s5xx: 0,
        bytes: 1,
      },
    ]);
  });

  it('counts each line once, and a half-written one when it is whole', async () => {
    const log = join(dir, 'sites.log');
    await syncVisits(dir);
    expect(db.$transaction).not.toHaveBeenCalled();

    const [first, second] = [visit('u7-p3', 1, 200, 100), visit('u7-p3', 2, 200, 30)];
    await writeFile(log, first + second.slice(0, 40));
    await syncVisits(dir);
    // One row of visits and one of usage.
    expect(written()).toHaveLength(2);
    expect(written().flat()).toContain(100);

    db.$executeRaw.mockClear();
    await syncVisits(dir);
    expect(written()).toHaveLength(0);
    await appendFile(log, second.slice(40));
    await syncVisits(dir);
    expect(written().flat()).toContain(30);
    expect(written().flat()).not.toContain(100);
    expect(Number(await readFile(join(dir, 'sites.offset'), 'utf8'))).toBe((await stat(log)).size);

    // Emptied: starts again.
    db.$executeRaw.mockClear();
    await writeFile(log, visit('u7-p3', 3, 200, 7));
    await syncVisits(dir);
    expect(written().flat()).toContain(7);
  });

  it('counts the lines again when the database was away', async () => {
    await writeFile(join(dir, 'sites.log'), visit('u7-p3', 1, 200, 55));
    await writeFile(join(dir, 'sites.offset'), '0');
    db.$transaction.mockRejectedValueOnce(new Error('away'));
    await expect(syncVisits(dir)).rejects.toThrow('away');
    db.$executeRaw.mockClear();
    await syncVisits(dir);
    expect(written().flat()).toContain(55);
  });
});

describe('CPU and memory of the containers', () => {
  const MB = 1024 * 1024;
  const sample = (at: number, cpuSeconds: number, memoryMb: number) => () =>
    Promise.resolve([
      {
        id: 'a',
        projectId: 3,
        createdAt: 0,
        at,
        cpuNs: cpuSeconds * 1e9,
        memoryBytes: memoryMb * MB,
      },
    ]);

  it('measures what was used since the last time', async () => {
    db.project.findMany.mockResolvedValue([{ id: 3, userId: 7 }]);
    const publish = vi.fn().mockResolvedValue(undefined);
    // Older than this worker: what it used before was already counted.
    await syncContainers(sample(0, 100, 50), publish);
    expect(publish).toHaveBeenLastCalledWith(3, { cpuPercent: 0, memoryMb: 50 });

    db.$executeRaw.mockClear();
    db.project.findMany.mockResolvedValue([]);
    // Three CPU seconds in 15: a fifth of one CPU. The project may be deleted by now.
    await syncContainers(sample(15_000, 103, 60), publish);
    expect(publish).toHaveBeenLastCalledWith(3, { cpuPercent: 20, memoryMb: 60 });
    expect(written()).toHaveLength(1);
    expect(written()[0]).toEqual(expect.arrayContaining([7, 3, 60]));

    // A restart sets the count back to zero.
    await syncContainers(sample(25_000, 1, 60), publish);
    expect(publish).toHaveBeenLastCalledWith(3, { cpuPercent: 10, memoryMb: 60 });
  });
});

describe('the monthly limits of a plan', () => {
  const plan = { name: 'Free', buildMinutes: 300, bandwidthGb: 10 };
  const used = (buildMinutes: number, bandwidth: number) =>
    db.usageDaily.aggregate.mockResolvedValue({
      _sum: { buildMinutes, bandwidth: BigInt(bandwidth) },
    });

  it('counts the account from the first of the month, deleted projects too', async () => {
    used(12, 5_000);
    const usage = await accountUsage(7, new Date('2026-12-27T20:00:00Z'));
    expect(usage).toMatchObject({
      buildMinutes: 12,
      bandwidth: 5_000,
      from: new Date('2026-12-01T00:00:00Z'),
      resetsAt: new Date('2027-01-01T00:00:00Z'),
    });
    expect(
      db.usageDaily.aggregate.mock.calls.map(([args]) => (args as { where: object }).where),
    ).toEqual([
      { userId: 7, date: { gte: usage.from } },
      { userId: 7, date: { gte: usage.from }, projectId: null },
    ]);
  });

  it('says which one is used up', async () => {
    used(299, 9_999_999_999);
    expect(await planLimitReached(7, plan)).toBeNull();
    used(300, 0);
    expect(await planLimitReached(7, plan)).toContain('300 build minutes');
    used(0, 10_000_000_000);
    expect(await planLimitReached(7, plan)).toContain('10 GB of bandwidth');
  });
});

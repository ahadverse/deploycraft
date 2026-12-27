import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  cronJob: { findMany: vi.fn(), update: vi.fn() },
  cronRun: { create: vi.fn(), update: vi.fn() },
}));
vi.mock('@/core/db', () => ({ prisma: db }));

const { cronMatches } = await import('@/worker/jobs/cron/schedule');
const { isPrivateAddress, runDueCronJobs, targetUrl } = await import('@/worker/jobs/cron');

const at = (iso: string) => new Date(iso);

describe('cron schedule (T42)', () => {
  it('matches minutes, hours, steps, ranges, lists and names', () => {
    expect(cronMatches('* * * * *', at('2026-12-25T10:07:00Z'))).toBe(true);
    expect(cronMatches('*/15 * * * *', at('2026-12-25T10:30:00Z'))).toBe(true);
    expect(cronMatches('*/15 * * * *', at('2026-12-25T10:31:00Z'))).toBe(false);
    expect(cronMatches('0 9-17 * * MON-FRI', at('2026-12-25T10:00:00Z'))).toBe(true); // Friday
    expect(cronMatches('0 9-17 * * MON-FRI', at('2026-12-26T10:00:00Z'))).toBe(false); // Saturday
    expect(cronMatches('5,10 0 1 JAN *', at('2027-01-01T00:10:00Z'))).toBe(true);
    expect(cronMatches('0 0 * * 7', at('2026-12-27T00:00:00Z'))).toBe(true); // 7 = Sunday
  });

  it('fires on either day field when both are set, and never on a bad expression', () => {
    expect(cronMatches('0 0 1 * MON', at('2026-12-28T00:00:00Z'))).toBe(true); // Monday, not the 1st
    expect(cronMatches('0 0 1 * MON', at('2026-12-29T00:00:00Z'))).toBe(false);
    expect(cronMatches('61 * * * *', at('2026-12-25T10:00:00Z'))).toBe(false);
    expect(cronMatches('* * *', at('2026-12-25T10:00:00Z'))).toBe(false);
  });
});

describe('cron targets (T42)', () => {
  it('sends a path to the live site and refuses private addresses', async () => {
    const url = await targetUrl({ id: 1, target: '/api/cron', liveUrl: 'https://site.apps.test/' });
    expect(url.toString()).toBe('https://site.apps.test/api/cron');
    await expect(targetUrl({ id: 1, target: '/x', liveUrl: null })).rejects.toThrow(/no live/);
    for (const target of [
      'http://127.0.0.1:2019/config',
      'http://10.0.0.5/',
      'http://[::1]/',
      'ftp://1.1.1.1/',
    ]) {
      await expect(targetUrl({ id: 1, target, liveUrl: null })).rejects.toThrow();
    }
    expect(isPrivateAddress('172.20.0.3')).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
  });
});

describe('cron runner (T42)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.cronRun.create.mockResolvedValue({ id: 1n });
  });

  it('runs only due jobs and records each run', async () => {
    db.cronJob.findMany.mockResolvedValue([
      {
        id: 1,
        schedule: '0 * * * *',
        target: '/hook',
        environment: { currentDeployment: { url: 'https://s.test' } },
      },
      {
        id: 2,
        schedule: '30 * * * *',
        target: '/hook',
        environment: { currentDeployment: { url: 'https://s.test' } },
      },
    ]);
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('ok', { status: 200 }));

    const count = await runDueCronJobs(at('2026-12-25T10:00:00Z'));

    expect(count).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(db.cronRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'SUCCESS', output: 'HTTP 200\nok' }),
      }),
    );
    expect(db.cronJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1 },
        data: expect.objectContaining({ lastStatus: 'SUCCESS' }),
      }),
    );
    fetchMock.mockRestore();
  });

  it('records a failed call as FAILED', async () => {
    db.cronJob.findMany.mockResolvedValue([
      {
        id: 3,
        schedule: '* * * * *',
        target: '/hook',
        environment: { currentDeployment: { url: 'https://s.test' } },
      },
    ]);
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('no', { status: 500 }));
    await runDueCronJobs(at('2026-12-25T10:00:00Z'));
    expect(db.cronRun.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }),
    );
    fetchMock.mockRestore();
  });
});

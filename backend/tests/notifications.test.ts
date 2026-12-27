import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '@/app';
import { jwtUtils } from '@/core/jwt';
import { notifyUser } from '@/modules/notifications';

const db = vi.hoisted(() => ({
  notificationChannel: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock('@/core/db', () => ({ prisma: db, pingDatabase: vi.fn() }));

const OWNER = 7;
const app = createApp();
const as = async (userId: number) => `token=${await jwtUtils.sign({ userId, role: 'USER' })}`;
// An IP literal: no DNS lookup in the test.
const HOOK = 'https://93.184.216.34/hook';

beforeEach(() => {
  vi.resetAllMocks();
  db.notificationChannel.create.mockImplementation(({ data }: { data: object }) => ({
    id: 1,
    ...data,
  }));
});
afterEach(() => vi.restoreAllMocks());

describe('notification channels (M8.5)', () => {
  const create = async (body: object) =>
    request(app)
      .post('/api/v1/notifications')
      .set('Cookie', await as(OWNER))
      .send(body);

  it('saves a webhook and an email channel', async () => {
    await create({
      channel: 'SLACK',
      target: HOOK,
      events: ['DEPLOY_FAILED', 'DEPLOY_FAILED'],
    }).then((res) => expect(res.status).toBe(201));
    expect(db.notificationChannel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: OWNER, events: ['DEPLOY_FAILED'] }),
      }),
    );
    expect(
      (await create({ channel: 'EMAIL', target: 'me@example.com', events: ['INCIDENT'] })).status,
    ).toBe(201);
  });

  it.each([
    ['SLACK', 'http://93.184.216.34/hook'],
    ['WEBHOOK', 'https://127.0.0.1/hook'],
    ['DISCORD', 'not a url'],
    ['EMAIL', 'not-an-email'],
  ])('refuses a bad %s target: %s', async (channel, target) => {
    expect((await create({ channel, target, events: ['INCIDENT'] })).status).toBe(400);
    expect(db.notificationChannel.create).not.toHaveBeenCalled();
  });

  it('hides another user’s channel', async () => {
    db.notificationChannel.findUnique.mockResolvedValue({
      id: 3,
      userId: 99,
      channel: 'SLACK',
      target: HOOK,
    });
    await request(app)
      .delete('/api/v1/notifications/3')
      .set('Cookie', await as(OWNER))
      .expect(404);
    expect(db.notificationChannel.delete).not.toHaveBeenCalled();
  });

  it('sends a test message, and says when email is not set up', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('ok'));
    db.notificationChannel.findUnique.mockResolvedValue({
      id: 3,
      userId: OWNER,
      channel: 'DISCORD',
      target: HOOK,
    });
    await request(app)
      .post('/api/v1/notifications/3/test')
      .set('Cookie', await as(OWNER))
      .expect(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    db.notificationChannel.findUnique.mockResolvedValue({
      id: 4,
      userId: OWNER,
      channel: 'EMAIL',
      target: 'a@b.co',
    });
    await request(app)
      .post('/api/v1/notifications/4/test')
      .set('Cookie', await as(OWNER))
      .expect(503);
  });

  it('notifies only channels that listen to the event, and never throws', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('no', { status: 500 }));
    db.notificationChannel.findMany.mockResolvedValue([
      { id: 1, channel: 'WEBHOOK', target: HOOK },
    ]);
    await expect(
      notifyUser(OWNER, 'CRON_FAILED', { title: 't', text: 'x' }),
    ).resolves.toBeUndefined();
    expect(db.notificationChannel.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: OWNER, events: { has: 'CRON_FAILED' } } }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

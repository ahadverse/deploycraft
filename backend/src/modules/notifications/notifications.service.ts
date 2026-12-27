import { prisma } from '@/core/db';
import { AppError, badRequest, notFound } from '@/core/errors/app-error';
import { assertPublicUrl } from '@/core/public-url';
import type { ChannelType } from '@/generated/prisma/enums';
import type { IRequestUser } from '@/modules/auth';
import { deliver } from './notifications.sender';
import type { NotificationEvent } from './notifications.types';

const channelSelect = {
  id: true,
  channel: true,
  target: true,
  events: true,
  createdAt: true,
  updatedAt: true,
} as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Slack, Discord and webhook targets are public https URLs; an email target is an address. */
const assertTarget = async (channel: ChannelType, target: string) => {
  if (channel === 'EMAIL') {
    if (!EMAIL.test(target)) throw badRequest('target must be an email address');
    return;
  }
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    throw badRequest('target must be a URL');
  }
  if (url.protocol !== 'https:') throw badRequest('target must be an https URL');
  try {
    await assertPublicUrl(url);
  } catch (error) {
    throw badRequest(`target is not reachable: ${(error as Error).message}`);
  }
};

const findOwn = async (id: number, user: IRequestUser) => {
  const channel = await prisma.notificationChannel.findUnique({
    where: { id },
    select: { ...channelSelect, userId: true },
  });
  // Another user's channel looks like a missing one.
  if (channel?.userId !== user.userId) throw notFound('Notification channel not found');
  return channel;
};

const list = (user: IRequestUser) =>
  prisma.notificationChannel.findMany({
    where: { userId: user.userId },
    orderBy: { id: 'asc' },
    select: channelSelect,
  });

const create = async (
  user: IRequestUser,
  data: { channel: ChannelType; target: string; events: NotificationEvent[] },
) => {
  await assertTarget(data.channel, data.target);
  return prisma.notificationChannel.create({
    data: { userId: user.userId, ...data, events: [...new Set(data.events)] },
    select: channelSelect,
  });
};

const update = async (
  id: number,
  user: IRequestUser,
  data: { target?: string; events?: NotificationEvent[] },
) => {
  const existing = await findOwn(id, user);
  if (data.target !== undefined) await assertTarget(existing.channel, data.target);
  return prisma.notificationChannel.update({
    where: { id },
    data: { target: data.target, events: data.events && [...new Set(data.events)] },
    select: channelSelect,
  });
};

const remove = async (id: number, user: IRequestUser) => {
  await findOwn(id, user);
  await prisma.notificationChannel.delete({ where: { id } });
};

/** Sends a test message now, so the user sees the channel works. */
const test = async (id: number, user: IRequestUser) => {
  const channel = await findOwn(id, user);
  try {
    await deliver(channel, 'TEST', {
      title: 'DeployCraft test notification',
      text: 'This channel is connected. Deploy, incident and cron alerts will arrive here.',
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      502,
      'NOTIFICATION_FAILED',
      `Test message not delivered: ${(error as Error).message}`,
    );
  }
};

export const NotificationService = { list, create, update, remove, test };

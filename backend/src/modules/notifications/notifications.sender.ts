import { prisma } from '@/core/db';
import { AppError } from '@/core/errors/app-error';
import { logger } from '@/core/logger';
import { assertPublicUrl } from '@/core/public-url';
import type { ChannelType } from '@/generated/prisma/enums';
import type { NotificationEvent } from './notifications.types';

// M8.5: deploy failed, incident and cron failed messages to Slack, Discord or a webhook.

const TIMEOUT_MS = 10_000;

export interface NotificationMessage {
  title: string;
  text: string;
  /** A page in DeployCraft where the user can see more. */
  url?: string;
}

export const emailNotConfigured = () =>
  new AppError(503, 'EMAIL_NOT_CONFIGURED', 'Email delivery is not set up on this server yet');

const body = (
  channel: ChannelType,
  event: NotificationEvent | 'TEST',
  message: NotificationMessage,
) => {
  const lines = [message.text, message.url].filter(Boolean).join('\n');
  if (channel === 'SLACK') return { text: `*${message.title}*\n${lines}` };
  if (channel === 'DISCORD') return { content: `**${message.title}**\n${lines}`.slice(0, 2000) };
  return { event, ...message, sentAt: new Date().toISOString() };
};

/** Sends one message to one channel. Throws when it cannot be delivered. */
export async function deliver(
  channel: { channel: ChannelType; target: string },
  event: NotificationEvent | 'TEST',
  message: NotificationMessage,
): Promise<void> {
  if (channel.channel === 'EMAIL') throw emailNotConfigured();
  const url = new URL(channel.target);
  await assertPublicUrl(url);
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/json', 'user-agent': 'DeployCraft-Notify/1.0' },
    body: JSON.stringify(body(channel.channel, event, message)),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The channel answered HTTP ${response.status}`);
}

/** Sends the message to every channel of the user that listens to the event. Never throws. */
export async function notifyUser(
  userId: number,
  event: NotificationEvent,
  message: NotificationMessage,
): Promise<void> {
  try {
    const channels = await prisma.notificationChannel.findMany({
      where: { userId, events: { has: event } },
      select: { id: true, channel: true, target: true },
    });
    await Promise.all(
      channels.map((channel) =>
        deliver(channel, event, message).catch((error: Error) =>
          logger.warn(`Notification ${channel.id} (${channel.channel}) not sent: ${error.message}`),
        ),
      ),
    );
  } catch (error) {
    logger.warn(`Notifications for user ${userId} not sent: ${(error as Error).message}`);
  }
}

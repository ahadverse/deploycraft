import { apiFetch } from '@deploycraft/api-client';

export type ChannelType = 'SLACK' | 'DISCORD' | 'EMAIL' | 'WEBHOOK';
export type NotificationEvent = 'DEPLOY_FAILED' | 'INCIDENT' | 'CRON_FAILED';

export type ChannelRow = {
  id: number;
  channel: ChannelType;
  target: string;
  events: NotificationEvent[];
  createdAt: string;
};

export const CHANNELS: Record<ChannelType, { label: string; placeholder: string; hint: string }> = {
  SLACK: {
    label: 'Slack',
    placeholder: 'https://hooks.slack.com/services/…',
    hint: 'An incoming webhook URL from your Slack app.',
  },
  DISCORD: {
    label: 'Discord',
    placeholder: 'https://discord.com/api/webhooks/…',
    hint: 'Channel settings → Integrations → Webhooks → Copy URL.',
  },
  EMAIL: {
    label: 'Email',
    placeholder: 'you@example.com',
    hint: 'Saved now; messages are sent once email delivery is set up on the server.',
  },
  WEBHOOK: {
    label: 'Webhook',
    placeholder: 'https://example.com/hooks/deploycraft',
    hint: 'Gets a JSON POST: { event, title, text, url, sentAt }.',
  },
};

export const EVENTS: Record<NotificationEvent, string> = {
  DEPLOY_FAILED: 'Deployment failed',
  INCIDENT: 'New incident',
  CRON_FAILED: 'Cron job failed',
};

export const listChannels = () => apiFetch<ChannelRow[]>('/notifications');

export const createChannel = (data: {
  channel: ChannelType;
  target: string;
  events: NotificationEvent[];
}) => apiFetch<ChannelRow>('/notifications', { method: 'POST', body: JSON.stringify(data) });

export const updateChannel = (
  id: number,
  data: { target?: string; events?: NotificationEvent[] },
) => apiFetch<ChannelRow>(`/notifications/${id}`, { method: 'PATCH', body: JSON.stringify(data) });

export const deleteChannel = (id: number) =>
  apiFetch<void>(`/notifications/${id}`, { method: 'DELETE' });

export const testChannel = (id: number) =>
  apiFetch<{ delivered: boolean }>(`/notifications/${id}/test`, { method: 'POST' });

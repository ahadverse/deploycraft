import { createHmac } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '@/app';

const sign = (body: string) =>
  `sha256=${createHmac('sha256', 'test-webhook-secret').update(body).digest('hex')}`;

describe('POST /webhooks/github (T09)', () => {
  it('rejects a bad signature with 401', async () => {
    const res = await request(createApp())
      .post('/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', 'sha256=00')
      .set('X-GitHub-Event', 'ping')
      .set('X-GitHub-Delivery', 'd-1')
      .send(JSON.stringify({ zen: 'hi' }));
    expect(res.status).toBe(401);
  });

  it('answers 401, not 500, to a form-encoded body', async () => {
    const res = await request(createApp()).post('/webhooks/github').type('form').send('payload=x');
    expect(res.status).toBe(401);
  });

  it('answers 401, not 500, to an empty POST', async () => {
    const res = await request(createApp()).post('/webhooks/github');
    expect(res.status).toBe(401);
  });

  it('accepts a signed ping and queues nothing', async () => {
    const body = JSON.stringify({ zen: 'hi' });
    const res = await request(createApp())
      .post('/webhooks/github')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', sign(body))
      .set('X-GitHub-Event', 'ping')
      .set('X-GitHub-Delivery', 'd-2')
      .send(body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ queued: false });
  });
});

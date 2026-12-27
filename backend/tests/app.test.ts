import type { AddressInfo } from 'node:net';
import type { ApiError } from '@deploycraft/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '@/app';
import { errorHandler } from '@/core/errors/global-error-handler';

function appThatThrows(error: () => unknown) {
  const app = express();
  app.get('/boom', async () => {
    throw error();
  });
  app.use(errorHandler);
  return app;
}

const errorOf = (res: { body: unknown }) => (res.body as ApiError).error;

describe('global error handling', () => {
  it('returns a welcome message and health endpoint at the API root', async () => {
    const res = await request(createApp()).get('/');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Welcome to the DeployCraft API',
      data: {
        service: 'DeployCraft API',
        status: 'running',
        health: '/api/v1/health',
      },
    });
  });

  it('refuses a change that another site asks a visitor’s browser for', async () => {
    const send = (from: string) =>
      request(createApp()).post('/api/v1/nope').set('Sec-Fetch-Site', from);
    expect((await send('same-site')).status).toBe(403);
    expect((await send('cross-site')).status).toBe(403);
    expect((await send('same-origin')).status).toBe(404); // let through: there is no such route
    expect((await request(createApp()).get('/').set('Sec-Fetch-Site', 'cross-site')).status).toBe(
      200,
    );
  });

  it('returns the standard body for an unknown route', async () => {
    const res = await request(createApp()).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect((res.body as ApiError).success).toBe(false);
    expect(errorOf(res).code).toBe('ROUTE_NOT_FOUND');
  });

  it('rejects invalid JSON with 400', async () => {
    const res = await request(createApp())
      .post('/api/v1/nope')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('INVALID_JSON');
  });

  it('lists the failing fields for a validation error', async () => {
    const app = appThatThrows(() => z.object({ name: z.string() }).parse({}));
    const res = await request(app).get('/boom');
    expect(res.status).toBe(400);
    expect(errorOf(res).details).toMatchObject([{ path: 'name' }]);
  });

  it('hides the message of an unexpected error', async () => {
    const res = await request(appThatThrows(() => new Error('secret detail'))).get('/boom');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret detail');
  });
});

describe('client IP', () => {
  it('trusts a proxy on a private network, not a public one', () => {
    const trust = createApp().get('trust proxy fn') as (ip: string, hop: number) => boolean;
    expect(trust('172.18.0.2', 0)).toBe(true);
    expect(trust('203.0.113.9', 0)).toBe(false);
  });
});

describe('server-sent events', () => {
  it('streams events and resumes after Last-Event-ID', async () => {
    const server = createApp().listen(0);
    const { port } = server.address() as AddressInfo;
    const controller = new AbortController();

    const res = await fetch(`http://127.0.0.1:${port}/api/v1/dev/sse`, {
      headers: { 'Last-Event-ID': '5' },
      signal: controller.signal,
    });
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const reader = (res.body as ReadableStream<Uint8Array>).getReader();
    let text = '';
    while (!text.includes('event: tick')) {
      text += new TextDecoder().decode((await reader.read()).value);
    }
    expect(text).toContain('id: 6');

    controller.abort();
    server.close();
  });
});

import { paginationQuerySchema, type ApiSuccess } from '@deploycraft/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { sendCreated, sendPaginated } from '@/core/http/api-response';

const app = express();
app.post('/items', (_req, res) => sendCreated(res, { id: 1 }, 'Created'));
app.get('/items', (req, res) => {
  sendPaginated(res, [{ id: 1 }], paginationQuerySchema.parse(req.query), 41);
});

describe('response handling', () => {
  it('wraps created data in the success shape', async () => {
    const res = await request(app).post('/items');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ success: true, message: 'Created', data: { id: 1 } });
  });

  it('adds pagination meta to lists', async () => {
    const res = await request(app).get('/items?page=2&limit=20');
    expect((res.body as ApiSuccess<unknown>).meta).toEqual({
      page: 2,
      limit: 20,
      total: 41,
      totalPages: 3,
    });
  });
});

import type { ApiSuccess, PaginationQuery } from '@deploycraft/shared';
import type { Response } from 'express';

/** Send every successful response through these helpers so all endpoints share one shape. */
export function sendSuccess<T>(res: Response, data: T, message?: string, status = 200) {
  const body: ApiSuccess<T> = { success: true, message, data };
  res.status(status).json(body);
}

export function sendCreated<T>(res: Response, data: T, message?: string) {
  sendSuccess(res, data, message, 201);
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  { page, limit }: PaginationQuery,
  total: number,
) {
  const meta = { page, limit, total, totalPages: Math.ceil(total / limit) };
  const body: ApiSuccess<T[]> = { success: true, data, meta };
  res.status(200).json(body);
}

export function sendNoContent(res: Response) {
  res.status(204).end();
}

import { apiErrorSchema, type ApiSuccess, type PaginationMeta } from '@deploycraft/shared';
import { ApiRequestError } from './errors';

const BASE_PATH = '/api/v1';

async function request(path: string, init: RequestInit) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${BASE_PATH}${path}`, { ...init, headers }).catch(() => {
    throw new ApiRequestError(0, 'NETWORK_ERROR', 'Cannot reach the server');
  });

  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(await response.json().catch(() => null));
    const error = parsed.success ? parsed.data.error : undefined;
    throw new ApiRequestError(
      response.status,
      error?.code ?? 'UNKNOWN_ERROR',
      error?.message ?? response.statusText,
      error?.details,
    );
  }

  return response;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await request(path, init);
  if (response.status === 204) return undefined as T;
  return ((await response.json()) as ApiSuccess<T>).data;
}

export async function apiFetchPage<T>(path: string, init: RequestInit = {}) {
  const response = await request(path, init);
  const { data, meta } = (await response.json()) as ApiSuccess<T[]>;
  return { data, meta: meta as PaginationMeta };
}

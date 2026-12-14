import type { z } from 'zod';
import type { apiErrorSchema } from '../schemas/api-error';
import type { paginationQuerySchema } from '../schemas/pagination';

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PaginationMeta extends PaginationQuery {
  total: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
  meta?: PaginationMeta;
}

export type ApiError = z.infer<typeof apiErrorSchema>;

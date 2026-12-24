import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiRequestError } from './errors';

function isClientError(error: Error) {
  return error instanceof ApiRequestError && error.status >= 400 && error.status < 500;
}

/** `onError` gets the query's or mutation's `meta` too, so a caller can skip errors it shows itself. */
export function createQueryClient(onError: (error: Error, meta?: Record<string, unknown>) => void) {
  return new QueryClient({
    queryCache: new QueryCache({ onError: (error, query) => onError(error, query.meta) }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => onError(error, mutation.meta),
    }),
    defaultOptions: {
      queries: { retry: (count, error) => !isClientError(error) && count < 2 },
    },
  });
}

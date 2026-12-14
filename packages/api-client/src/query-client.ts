import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiRequestError } from './errors';

function isClientError(error: Error) {
  return error instanceof ApiRequestError && error.status >= 400 && error.status < 500;
}

export function createQueryClient(onError: (error: Error) => void) {
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: { retry: (count, error) => !isClientError(error) && count < 2 },
    },
  });
}

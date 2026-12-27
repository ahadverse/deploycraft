import type { PaginationMeta } from '@deploycraft/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

type Page<T> = { data: T[]; meta: PaginationMeta };

/**
 * A page of an admin list. The old rows stay while the next page loads, the page after
 * this one is fetched ahead so "Next" feels instant, and the table shows the error itself.
 */
export function useListQuery<T>(
  key: readonly unknown[],
  query: string,
  fetch: (query: string) => Promise<Page<T>>,
) {
  const queryClient = useQueryClient();
  const result = useQuery({
    queryKey: [...key, query],
    queryFn: () => fetch(query),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    meta: { inlineError: true },
  });

  const meta = result.data?.meta;
  useEffect(() => {
    if (!meta || meta.page >= meta.totalPages) return;
    const next = new URLSearchParams(query);
    next.set('page', String(meta.page + 1));
    const nextQuery = next.toString();
    void queryClient.prefetchQuery({
      queryKey: [...key, nextQuery],
      queryFn: () => fetch(nextQuery),
      staleTime: 15_000,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key and fetch are stable per page
  }, [meta?.page, meta?.totalPages, query, queryClient]);

  return result;
}

import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

export type SortOrder = 'asc' | 'desc';
export const PAGE_SIZES = [10, 20, 50, 100] as const;

interface Options<F extends string> {
  /** The column the list is sorted by when the URL names none. */
  sort: string;
  order?: SortOrder;
  /** Filter names; each is a URL parameter and an API parameter of the same name. */
  filters?: readonly F[];
  /** Filters that start set (e.g. reports open on "Pending"); "all" in the URL clears one. */
  defaults?: Partial<Record<F, string>>;
}

/**
 * The state of an admin list (page, page size, search, sort, filters), kept in the URL so the
 * back button, a reload and a shared link all show the same view.
 */
export function useListParams<F extends string = never>({
  sort: defaultSort,
  order: defaultOrder = 'desc',
  filters: filterKeys = [],
  defaults = {},
}: Options<F>) {
  const [params, setParams] = useSearchParams();

  const limitParam = Number(params.get('limit'));
  const limit = (PAGE_SIZES as readonly number[]).includes(limitParam) ? limitParam : 20;
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  const search = params.get('q') ?? '';
  const sort = params.get('sort') ?? defaultSort;
  const orderParam = params.get('order');
  const order: SortOrder =
    orderParam === 'asc' || orderParam === 'desc' ? orderParam : defaultOrder;

  const filterValues = useMemo(() => {
    const values = {} as Record<F, string>;
    for (const key of filterKeys) {
      const raw = params.get(key);
      values[key] = raw === 'all' ? '' : (raw ?? defaults[key] ?? '');
    }
    return values;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keys and defaults are constants
  }, [params]);

  const update = useCallback(
    (patch: Record<string, string | number | undefined>, keepPage = false) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value === undefined || value === '') next.delete(key);
            else next.set(key, String(value));
          }
          // A new search, filter or sort starts again at page 1.
          if (!keepPage) next.delete('page');
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const setFilter = (key: F, value: string) =>
    // An empty choice on a filter with a default is written as "all".
    update({ [key]: value === '' && defaults[key] ? 'all' : value });

  const activeFilters = filterKeys.filter((key) => filterValues[key] !== '').length;

  /** The query string for the API. */
  const apiQuery = useMemo(() => {
    const query = new URLSearchParams({ page: String(page), limit: String(limit), sort, order });
    if (search.trim()) query.set('search', search.trim());
    for (const key of filterKeys) if (filterValues[key]) query.set(key, filterValues[key]);
    return query.toString();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filterKeys is constant
  }, [page, limit, sort, order, search, filterValues]);

  return {
    page,
    limit,
    search,
    sort,
    order,
    filters: filterValues,
    activeFilters,
    apiQuery,
    setPage: (value: number) => update({ page: value > 1 ? value : undefined }, true),
    setLimit: (value: number) => update({ limit: value === 20 ? undefined : value }),
    setSearch: (value: string) => update({ q: value.trim() ? value : undefined }),
    setFilter,
    /** Same column: flip the order. New column: start with `first` (default ascending). */
    toggleSort: (column: string, first: SortOrder = 'asc') =>
      update(
        column === sort
          ? { sort: column, order: order === 'asc' ? 'desc' : 'asc' }
          : { sort: column, order: first },
      ),
    /** Clears the search and every filter; page size and sort stay. */
    clearFilters: () =>
      update({
        q: undefined,
        ...Object.fromEntries(filterKeys.map((key) => [key, defaults[key] ? 'all' : undefined])),
      }),
  };
}

export type ListParams = ReturnType<typeof useListParams>;

import { cn, Skeleton } from '@deploycraft/ui';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icons';
import type { SortOrder } from './use-list-params';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** The API sort field; without it the column does not sort. */
  sortKey?: string;
  /** The order a first click gives: dates and numbers usually want "desc". */
  firstOrder?: SortOrder;
  align?: 'left' | 'right';
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  sort,
  order,
  onSort,
  loading,
  fetching,
  error,
  empty,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string | number;
  sort?: string;
  order?: SortOrder;
  onSort?: (column: string, first: SortOrder) => void;
  loading?: boolean;
  /** A new page is loading while the old rows stay on screen. */
  fetching?: boolean;
  error?: string;
  empty: { icon?: IconName; title: string; description?: string; action?: ReactNode };
  onRowClick?: (row: T) => void;
}) {
  const empties = !loading && (error !== undefined || !rows || rows.length === 0);
  const align = (c: Column<T>) => (c.align === 'right' ? 'text-right' : 'text-left');

  return (
    <div className="relative overflow-hidden rounded-xl border bg-card shadow-xs">
      {fetching && !loading && (
        <div
          className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary/60"
          aria-hidden="true"
        />
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b bg-muted/50">
            <tr>
              {columns.map((c) => {
                const active = c.sortKey !== undefined && c.sortKey === sort;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn(
                      'h-10 px-4 text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase',
                      align(c),
                      c.className,
                    )}
                  >
                    {c.sortKey && onSort ? (
                      <button
                        type="button"
                        onClick={() => onSort(c.sortKey!, c.firstOrder ?? 'asc')}
                        className={cn(
                          'inline-flex items-center gap-1 rounded uppercase hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                          active && 'text-foreground',
                        )}
                      >
                        {c.header}
                        <Icon
                          name={active ? (order === 'asc' ? 'sortUp' : 'sortDown') : 'sortNone'}
                          className={cn('size-3.5', !active && 'opacity-40')}
                        />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody
            className={cn('divide-y', fetching && !loading && 'opacity-60 transition-opacity')}
          >
            {loading
              ? Array.from({ length: 6 }, (_, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c.key} className="px-4 py-3.5">
                        <Skeleton className="h-4 w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows?.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      'transition-colors hover:bg-muted/40',
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn('px-4 py-3 align-middle', align(c), c.className)}
                      >
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {/* Under the table, which is wider than a phone, so the message is always in view. */}
      {empties && (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-2 px-4 py-14 text-center">
          <span
            className={cn(
              'grid size-10 place-items-center rounded-full',
              error
                ? 'bg-destructive/10 text-destructive'
                : 'bg-secondary text-secondary-foreground',
            )}
          >
            <Icon name={error ? 'x' : (empty.icon ?? 'inbox')} className="size-5" />
          </span>
          <p className="font-medium">{error ? 'Could not load this list' : empty.title}</p>
          <p className="text-sm text-muted-foreground">{error ?? empty.description}</p>
          {!error && empty.action}
        </div>
      )}
    </div>
  );
}

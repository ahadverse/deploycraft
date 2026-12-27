import type { PaginationMeta } from '@deploycraft/shared';
import { cn } from '@deploycraft/ui';
import { Icon } from '@/components/icons';
import { PAGE_SIZES } from './use-list-params';

type Slot = number | 'gap-start' | 'gap-end';

/** 1 … 98 99 100 [101] 102 103 … 125: the first and last page, and a window around the current one. */
export function pageSlots(page: number, totalPages: number): Slot[] {
  if (totalPages <= 9) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const from = Math.max(2, Math.min(page - 3, totalPages - 6));
  const to = Math.min(totalPages - 1, Math.max(page + 2, 7));
  const slots: Slot[] = [1];
  if (from > 2) slots.push('gap-start');
  for (let p = from; p <= to; p++) slots.push(p);
  if (to < totalPages - 1) slots.push('gap-end');
  slots.push(totalPages);
  return slots;
}

const cell =
  'inline-flex h-9 min-w-9 items-center justify-center gap-1 border-l px-3 text-sm first:border-l-0 transition-colors';

export function Pagination({
  meta,
  onPage,
  onLimit,
  noun = 'results',
}: {
  meta: PaginationMeta;
  onPage: (page: number) => void;
  onLimit?: (limit: number) => void;
  noun?: string;
}) {
  const totalPages = Math.max(1, meta.totalPages);
  const page = Math.min(meta.page, totalPages);
  const from = meta.total === 0 ? 0 : (page - 1) * meta.limit + 1;
  const to = Math.min(page * meta.limit, meta.total);
  const n = (value: number) => value.toLocaleString();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        <nav
          aria-label="Pagination"
          className="inline-flex max-w-full overflow-x-auto rounded-lg border bg-card shadow-xs"
        >
          <button
            type="button"
            className={cn(
              cell,
              'text-foreground hover:bg-muted disabled:pointer-events-none disabled:text-muted-foreground/50',
            )}
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <Icon name="prev" className="size-3.5" /> Back
          </button>
          {pageSlots(page, totalPages).map((slot) =>
            typeof slot === 'number' ? (
              <button
                key={slot}
                type="button"
                aria-current={slot === page ? 'page' : undefined}
                className={cn(
                  cell,
                  'tabular-nums',
                  slot === page
                    ? 'bg-foreground font-semibold text-background'
                    : 'text-foreground hover:bg-muted',
                )}
                onClick={() => onPage(slot)}
              >
                {n(slot)}
              </button>
            ) : (
              <span key={slot} className={cn(cell, 'text-muted-foreground')} aria-hidden="true">
                …
              </span>
            ),
          )}
          <button
            type="button"
            className={cn(
              cell,
              'text-foreground hover:bg-muted disabled:pointer-events-none disabled:text-muted-foreground/50',
            )}
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            Next <Icon name="next" className="size-3.5" />
          </button>
        </nav>
        <p className="text-xs text-muted-foreground tabular-nums">
          {meta.total === 0 ? `No ${noun}` : `${n(from)}–${n(to)} of ${n(meta.total)} ${noun}`}
        </p>
      </div>
      {onLimit && (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Rows per page
          <select
            className="h-9 rounded-lg border bg-card px-2 text-sm text-foreground shadow-xs"
            value={meta.limit}
            onChange={(e) => onLimit(Number(e.target.value))}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

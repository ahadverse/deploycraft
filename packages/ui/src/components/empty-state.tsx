import { cn } from 'cn';
import { Inbox, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
  title,
  description,
  action,
  tone = 'empty',
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  /** "error" when something could not be loaded. */
  tone?: 'empty' | 'error';
  className?: string;
}) {
  const Icon = tone === 'error' ? TriangleAlert : Inbox;
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed bg-card px-6 py-12 text-center',
        className,
      )}
    >
      <span
        className={cn(
          'mb-2 grid size-11 place-items-center rounded-full',
          tone === 'error'
            ? 'bg-destructive/10 text-destructive'
            : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="font-medium">{title}</p>
      {description ? (
        <p className="max-w-sm text-sm break-words text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

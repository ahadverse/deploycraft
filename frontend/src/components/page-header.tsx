import { ArrowLeft, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  icon?: LucideIcon;
  title: ReactNode;
  /** Beside the title, e.g. a status. */
  badge?: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
}

/** The top of every dashboard page. */
export function PageHeader({
  icon: Icon,
  title,
  badge,
  description,
  back,
  actions,
}: PageHeaderProps) {
  return (
    <div className="space-y-4">
      {back && (
        <Link
          href={back.href}
          className="inline-flex max-w-full items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{back.label}</span>
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          {Icon && (
            <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand ring-1 ring-brand/15 ring-inset sm:grid">
              <Icon className="size-5" aria-hidden />
            </span>
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{title}</h1>
              {badge}
            </div>
            {description && (
              <p className="text-sm break-words text-muted-foreground">{description}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

import { cn } from '@deploycraft/ui';
import type { ReactNode } from 'react';
import type { Feature } from './content';

export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mx-auto w-full max-w-6xl px-4 sm:px-6', className)}>{children}</div>;
}

export function Section({
  id,
  eyebrow,
  title,
  text,
  muted,
  children,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  text: string;
  muted?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        'scroll-mt-16 border-t py-16 sm:py-24',
        muted && 'bg-accent/60 dark:bg-muted/40',
      )}
    >
      <Container>
        <div className="reveal max-w-2xl space-y-3">
          <p className="text-sm font-semibold text-brand">{eyebrow}</p>
          <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
          <p className="text-muted-foreground">{text}</p>
        </div>
        <div className="mt-10">{children}</div>
      </Container>
    </section>
  );
}

export function FeatureGrid({ items, className }: { items: Feature[]; className?: string }) {
  return (
    <ul className={cn('reveal-each grid gap-6 sm:grid-cols-2', className)}>
      {items.map((item) => (
        <li key={item.title} className="group flex gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand transition duration-300 group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground">
            <item.icon className="size-4" aria-hidden />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">{item.title}</h3>
            <p className="text-sm text-muted-foreground">{item.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** An example window, to show what a part of the product looks like. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
      <div className="border-b px-4 py-2.5 text-xs font-medium text-muted-foreground">{title}</div>
      <div className="p-4">{children}</div>
    </div>
  );
}

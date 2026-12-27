'use client';

import { cn } from '@deploycraft/ui';
import { Check, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { pipeline } from './content';
import { Panel } from './parts';

const STEP_MS = 620;
/** How long the finished deployment stays before the next one starts, in steps. */
const REST = 8;

/** A deployment that runs over and over: each step turns from waiting to running to done. */
export function DeployDemo() {
  const [tick, setTick] = useState(0);
  const done = Math.min(tick, pipeline.length);
  const live = done === pipeline.length;

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const show = setTimeout(() => setTick(pipeline.length), 0);
      return () => clearTimeout(show);
    }
    const timer = setInterval(
      () => setTick((now) => (now + 1) % (pipeline.length + REST)),
      STEP_MS,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <Panel title="main · production">
      <ul className="space-y-2.5">
        {pipeline.map((step, index) => (
          <li
            key={step.name}
            className={cn(
              'flex items-center gap-3 text-sm transition-colors duration-300',
              index > done && 'text-muted-foreground',
            )}
          >
            {index < done ? (
              <span className="pop flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="size-3" aria-hidden />
              </span>
            ) : index === done ? (
              <LoaderCircle className="size-5 animate-spin text-brand" aria-hidden />
            ) : (
              <span className="size-5 rounded-full border-2 border-dashed" />
            )}
            {step.name}
          </li>
        ))}
      </ul>
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${(done / pipeline.length) * 100}%` }}
        />
      </div>
      <p className="mt-3 flex items-center gap-2 font-mono text-xs text-muted-foreground">
        <span
          aria-hidden
          className={cn(
            'size-2 shrink-0 rounded-full transition-colors duration-500',
            live ? 'bg-emerald-500' : 'animate-pulse bg-amber-500',
          )}
        />
        {live ? 'Live at https://my-site.your-domain.com' : `${pipeline[done]?.name}…`}
      </p>
    </Panel>
  );
}

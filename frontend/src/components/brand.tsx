import { cn, LogoMark } from '@deploycraft/ui';

export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5 font-semibold tracking-tight', className)}>
      <LogoMark className="size-8 shrink-0" />
      DeployCraft
    </span>
  );
}

import { cn } from '@deploycraft/ui';
import { TECH_ICONS } from './tech-icons';

type Tech = keyof typeof TECH_ICONS;

/** Names that are typed or detected differently from the logo's. */
const ALIASES: Record<string, Tech> = {
  'create react app': 'React',
  'vue cli': 'Vue',
  node: 'Node.js',
  next: 'Next.js',
  'next.js (static)': 'Next.js',
  nest: 'NestJS',
};

export function techOf(framework: string | null): Tech {
  const name = framework?.trim().toLowerCase() ?? '';
  const known = (Object.keys(TECH_ICONS) as Tech[]).find((tech) => tech.toLowerCase() === name);
  return known ?? ALIASES[name] ?? 'Node.js';
}

export function TechLogo({ tech, className }: { tech: Tech; className?: string }) {
  const { color, path } = TECH_ICONS[tech];
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn('fill-foreground', className)}
      style={color ? { fill: color } : undefined}
    >
      <path d={path} />
    </svg>
  );
}

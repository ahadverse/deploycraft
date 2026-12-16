'use client';

import { Button } from '@deploycraft/ui';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  const toggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = document as Document & {
      startViewTransition?: (callback: () => void) => void;
    };

    if (reduce || typeof doc.startViewTransition !== 'function') {
      document.documentElement.classList.add('theme-fade');
      setTheme(next);
      setTimeout(() => document.documentElement.classList.remove('theme-fade'), 600);
      return;
    }

    doc.startViewTransition(() => setTheme(next));
  };

  return (
    <Button
      variant="outline"
      size="icon"
      className="rounded-full [&_svg]:transition-transform [&_svg]:duration-300 active:[&_svg]:rotate-[35deg] active:[&_svg]:scale-90"
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
      onClick={toggleTheme}
    >
      <Moon className="size-4 dark:hidden" />
      <Sun className="hidden size-4 dark:block" />
    </Button>
  );
}

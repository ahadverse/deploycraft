'use client';

import { createQueryClient } from '@deploycraft/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toast, Toaster } from 'sonner';
import { ThemeProvider } from '@/components/theme-provider';

export function Providers({ children }: { children: ReactNode }) {
  // A query that shows its own error on the page sets meta.inlineError, so it is not toasted twice.
  const [queryClient] = useState(() =>
    createQueryClient((error, meta) => {
      if (meta?.inlineError) return;
      toast.error(error.message);
    }),
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster richColors position="top-right" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

'use client';

import { ErrorView } from '@deploycraft/ui';
import './globals.css';

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className="font-sans">
      <body className="min-h-screen antialiased">
        <ErrorView title="Something went wrong" onRetry={retry} />
      </body>
    </html>
  );
}

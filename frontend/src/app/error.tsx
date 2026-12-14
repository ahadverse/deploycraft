'use client';

import { ErrorView } from '@deploycraft/ui';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const message = error instanceof Error ? error.message : undefined;
  return <ErrorView title="Something went wrong" message={message} onRetry={retry} />;
}

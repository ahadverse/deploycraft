'use client';

import { useSearchParams } from 'next/navigation';

/** Why the user landed here, e.g. an expired "log in as user" link from the admin panel. */
export function LoginNotice() {
  const error = useSearchParams().get('error');
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {error}
    </p>
  );
}

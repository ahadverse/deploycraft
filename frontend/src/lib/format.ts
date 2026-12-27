/** "27 Dec 2026, 19:07" in the reader's own language and time zone. */
export const dateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export const dateOnly = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** "ROLLED_BACK" reads "Rolled back"; severities keep their name (SEV1). */
export const statusLabel = (status: string) =>
  /^SEV\d$/.test(status)
    ? status
    : status === 'PR'
      ? 'Pull request'
      : status.charAt(0).toUpperCase() + status.slice(1).toLowerCase().replaceAll('_', ' ');

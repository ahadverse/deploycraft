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

/** 1234567 reads "1.2 MB". Counted in thousands, as plans and hosting bills do. */
export const bytes = (count: number) => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = count;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${unit === 0 || value >= 100 ? Math.round(value) : Number(value.toFixed(1))} ${units[unit]}`;
};

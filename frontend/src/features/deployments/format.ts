export const RUNNING_STATUSES = ['PENDING', 'BUILDING'];

/** "1m 05s" from two times; the end defaults to now. */
export function duration(start: string | null, end: string | null, now = Date.now()) {
  if (!start) return '—';
  const ms = (end ? new Date(end).getTime() : now) - new Date(start).getTime();
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
}

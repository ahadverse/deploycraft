import { createHash } from 'node:crypto';

/** Canonical JSON: sorted keys, so Postgres JSONB key reordering doesn't break the hash. */
export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return '[' + value.map(stableStringify).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(obj[k])).join(',') + '}';
}

export interface AuditHashInput {
  prevHash: string | null;
  actorId: number | null;
  ownerId: number | null;
  isAdmin: boolean;
  action: string;
  resourceType: string;
  resourceId: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  ts: string;
}

export function computeAuditHash(input: AuditHashInput): string {
  const payload = [
    input.prevHash ?? '',
    input.actorId ?? '',
    input.ownerId ?? '',
    input.isAdmin ? '1' : '0',
    input.action,
    input.resourceType,
    input.resourceId ?? '',
    stableStringify(input.before),
    stableStringify(input.after),
    input.ip ?? '',
    input.ts,
  ].join('|');
  return createHash('sha256').update(payload).digest('hex');
}

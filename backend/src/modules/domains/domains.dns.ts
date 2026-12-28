import { promises as dns } from 'node:dns';

// T50: which DNS records a domain needs, and whether they are there.

export type RecordState = 'ok' | 'missing' | 'wrong';

export interface DnsRecord {
  type: 'TXT' | 'CNAME' | 'A';
  /** The full name, as DNS is asked for it. */
  name: string;
  /** The name without the domain, as DNS providers want it typed: they add the domain. */
  host: string;
  value: string;
}

export interface CheckedRecord extends DnsRecord {
  state: RecordState;
  /** What DNS answered, when it answered something else. */
  found?: string[];
}

export interface Resolver {
  resolveTxt(name: string): Promise<string[][]>;
  resolveCname(name: string): Promise<string[]>;
  resolve4(name: string): Promise<string[]>;
}

const LOOKUP_TIMEOUT_MS = 5_000;
const NOT_FOUND = new Set(['ENOTFOUND', 'ENODATA', 'ESERVFAIL', 'ETIMEOUT', 'ECONNREFUSED']);

export const txtName = (hostname: string) => `_deploycraft.${hostname}`;
export const txtValue = (token: string) => `deploycraft-verify=${token}`;

const hostIn = (name: string, zone: string) =>
  name === zone ? '@' : name.slice(0, -(zone.length + 1));

export function requiredRecords(input: {
  hostname: string;
  verifyToken: string;
  cnameTarget: string;
  serverIp: string | undefined;
  /** The domain that was bought. The hostname is this, or a name under it. */
  zone: string;
}): DnsRecord[] {
  const { hostname, zone } = input;
  const txt: DnsRecord = {
    type: 'TXT',
    name: txtName(hostname),
    host: hostIn(txtName(hostname), zone),
    value: txtValue(input.verifyToken),
  };
  const target = { name: hostname, host: hostIn(hostname, zone) };
  // The bought domain itself cannot have a CNAME.
  const route: DnsRecord =
    hostname === zone
      ? { type: 'A', ...target, value: input.serverIp ?? 'the server IP' }
      : { type: 'CNAME', ...target, value: input.cnameTarget };
  return [txt, route];
}

/** Answers null when there is no record yet, or DNS did not answer in time. */
async function ask<T>(lookup: () => Promise<T>): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS);
  });
  try {
    return await Promise.race([lookup(), timeout]);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code && NOT_FOUND.has(code)) return null;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const clean = (name: string) => name.toLowerCase().replace(/\.$/, '');

/**
 * Checks each record. The domain is verified when the TXT record matches and it points to the
 * platform: a matching CNAME, or an A record with the server IP.
 */
export async function checkRecords(
  records: DnsRecord[],
  serverIp: string | undefined,
  resolver: Resolver = dns,
): Promise<{ verified: boolean; records: CheckedRecord[] }> {
  const checked: CheckedRecord[] = [];
  let txtOk = false;
  let routeOk = false;

  for (const record of records) {
    if (record.type === 'TXT') {
      const answer = await ask(() => resolver.resolveTxt(record.name));
      const values = answer?.map((chunks) => chunks.join('')) ?? [];
      txtOk = values.includes(record.value);
      checked.push({
        ...record,
        state: txtOk ? 'ok' : values.length ? 'wrong' : 'missing',
        ...(values.length && !txtOk ? { found: values } : {}),
      });
      continue;
    }

    // CNAME or A: either one pointing at the platform is enough.
    const [cnames, addresses] = await Promise.all([
      ask(() => resolver.resolveCname(record.name)),
      ask(() => resolver.resolve4(record.name)),
    ]);
    const cnameOk = Boolean(cnames?.some((c) => clean(c) === clean(record.value)));
    const aOk = Boolean(serverIp && addresses?.includes(serverIp));
    routeOk = cnameOk || aOk;
    const found = [...(cnames ?? []), ...(addresses ?? [])];
    checked.push({
      ...record,
      state: routeOk ? 'ok' : found.length ? 'wrong' : 'missing',
      ...(found.length && !routeOk ? { found } : {}),
    });
  }

  return { verified: txtOk && routeOk, records: checked };
}

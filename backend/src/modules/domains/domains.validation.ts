import { getDomain } from 'tldts';
import { badRequest } from '@/core/errors/app-error';

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * T50: a hostname as stored: trimmed, lower case, no trailing dot. Throws a 400 that says what
 * is wrong. `appsDomain`: the platform's own domain, which no user may claim.
 */
export function normalizeHostname(raw: string, appsDomain: string): string {
  const hostname = raw.trim().toLowerCase().replace(/\.$/, '');
  if (!hostname) throw badRequest('Enter a domain name');
  if (/^[a-z][a-z0-9+.-]*:\/\//.test(hostname) || hostname.includes('/')) {
    throw badRequest('Enter only the domain name, without http:// or a path');
  }
  if (hostname.includes(':')) throw badRequest('A domain name cannot have a port');
  if (hostname.includes('*')) throw badRequest('Wildcard domains are not supported');
  if (hostname.length > 253) throw badRequest('A domain name has at most 253 characters');

  const labels = hostname.split('.');
  if (labels.length < 2) throw badRequest('A domain name needs at least one dot (example.com)');
  for (const label of labels) {
    if (!LABEL.test(label)) {
      throw badRequest(
        `"${label}" is not valid: each part has 1–63 letters, digits or "-" and no "-" at either end`,
      );
    }
  }
  if (/^\d+$/.test(labels.at(-1)!)) throw badRequest('Use a domain name, not an IP address');

  const own = appsDomain.toLowerCase();
  if (hostname === own || hostname.endsWith(`.${own}`)) {
    throw badRequest(`Domains under ${own} are given by the platform and cannot be added`);
  }
  return hostname;
}

/** The domain as it was bought, and as the DNS provider lists it: shop.example.com.bd → example.com.bd. */
export const zoneOf = (hostname: string) => getDomain(hostname) ?? hostname;

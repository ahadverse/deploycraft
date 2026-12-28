import { config } from '@/core/config';
import type { Prisma } from '@/generated/prisma/client';

/** Production is <slug>.<domain>; other environments get <slug>--<name>.<domain>. */
export function siteHost(slug: string, environment: string): string {
  const suffix = environment.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const label = suffix === 'production' ? slug : `${slug}--${suffix}`;
  // Both parts end up in a config file, so nothing but DNS characters may pass.
  if (!/^[a-z0-9-]+$/.test(label)) throw new Error(`Not a usable host name: ${label}`);
  return `${label.slice(0, 63).replace(/-+$/, '')}.${config.APPS_DOMAIN}`;
}

export const siteUrl = (host: string) => `${config.APPS_SCHEME}://${host}`;

/** The user's own domain of an environment: the first one that is served (caddy-sync/domains.ts). */
export const ownDomain = {
  where: { sslStatus: { in: ['VERIFIED', 'ACTIVE'] }, redirectTo: null },
  orderBy: { id: 'asc' },
  take: 1,
  select: { hostname: true },
} satisfies Prisma.Environment$domainsArgs;

/** The address to show and open: the user's own domain always comes before the platform's. */
export const shownUrl = <T extends string | null>(own: { hostname: string }[], platformUrl: T) =>
  platformUrl && own[0] ? `https://${own[0].hostname}` : platformUrl;

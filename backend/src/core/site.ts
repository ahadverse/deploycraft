import { config } from '@/core/config';

/** Production is <slug>.<domain>; other environments get <slug>--<name>.<domain>. */
export function siteHost(slug: string, environment: string): string {
  const suffix = environment.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const label = suffix === 'production' ? slug : `${slug}--${suffix}`;
  // Both parts end up in a config file, so nothing but DNS characters may pass.
  if (!/^[a-z0-9-]+$/.test(label)) throw new Error(`Not a usable host name: ${label}`);
  return `${label.slice(0, 63).replace(/-+$/, '')}.${config.APPS_DOMAIN}`;
}

export const siteUrl = (host: string) => `${config.APPS_SCHEME}://${host}`;

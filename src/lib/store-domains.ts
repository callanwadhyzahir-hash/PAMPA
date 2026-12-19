/**
 * Custom domains that serve one store at their root.
 * Keys are bare hostnames (no "www."), values are store slugs.
 */
export const STORE_DOMAINS: Record<string, string> = {
  'valletech.tech': 'valletech',
};

export function storeSlugForHost(host: string | null): string | null {
  if (!host) return null;
  const bare = host.split(':')[0].toLowerCase().replace(/^www\./, '');
  return STORE_DOMAINS[bare] ?? null;
}

export function storeDomainForSlug(slug: string | undefined): string | null {
  if (!slug) return null;
  const wanted = slug.toLowerCase();
  return Object.keys(STORE_DOMAINS).find((domain) => STORE_DOMAINS[domain] === wanted) ?? null;
}

/** Public address of a store: its own domain when it has one, else the PAMPA path. */
export function storePublicUrl(slug: string, fallbackOrigin: string, path = ''): string {
  const domain = storeDomainForSlug(slug);
  return domain ? `https://${domain}${path}` : `${fallbackOrigin}/c/${slug}${path}`;
}

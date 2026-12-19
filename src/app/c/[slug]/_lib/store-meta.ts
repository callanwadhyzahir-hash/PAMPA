import type { StorefrontCatalog } from '@/services/storefront/storefront.service';

// Server side: talk to the API directly (NEXT_PUBLIC_API_URL is a relative browser path).
const apiBaseUrl = (process.env.BACKEND_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');

/** Server-side catalog read for metadata, icons and share images. Null when missing. */
export async function fetchStoreCatalog(slug: string): Promise<StorefrontCatalog | null> {
  try {
    const response = await fetch(`${apiBaseUrl}/storefront/${encodeURIComponent(slug)}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: StorefrontCatalog };
    return body.data ?? null;
  } catch {
    return null;
  }
}

/** First letter of the store name, upper case, for the favicon. */
export function storeInitial(name: string | undefined, slug: string): string {
  return ((name ?? '').trim().charAt(0) || slug.charAt(0) || '·').toUpperCase();
}

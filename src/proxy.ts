import { NextResponse, type NextRequest } from 'next/server';

/**
 * Custom domains that serve one store at their root.
 * Keys are bare hostnames (no "www."), values are store slugs.
 */
const STORE_DOMAINS: Record<string, string> = {
  'valletech.tech': 'valletech',
};

function storeSlugForHost(host: string | null): string | null {
  if (!host) return null;
  const bare = host.split(':')[0].toLowerCase().replace(/^www\./, '');
  return STORE_DOMAINS[bare] ?? null;
}

export function proxy(request: NextRequest) {
  const slug = storeSlugForHost(request.headers.get('host'));
  if (!slug) return NextResponse.next();

  const { pathname } = request.nextUrl;
  const prefix = `/c/${slug}`;

  // Links inside the store still point to /c/<slug>/...: send them to the clean URL.
  if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(prefix.length) || '/';
    return NextResponse.redirect(url);
  }

  const url = request.nextUrl.clone();
  url.pathname = pathname === '/' ? prefix : `${prefix}${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip API calls, Next internals and any file with an extension (public assets).
  matcher: ['/((?!api/|_next/|.*\\.[^/]+$).*)'],
};

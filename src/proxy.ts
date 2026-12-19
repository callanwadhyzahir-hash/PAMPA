import { NextResponse, type NextRequest } from 'next/server';

import { storeSlugForHost } from '@/lib/store-domains';

// Generated metadata files (favicon, share image) are served at their own path:
// link previews may not follow a redirect.
const METADATA_ROUTE = /\/(icon|apple-icon|opengraph-image|twitter-image)(\/|$)/;

export function proxy(request: NextRequest) {
  const slug = storeSlugForHost(request.headers.get('host'));
  if (!slug) return NextResponse.next();

  const { pathname } = request.nextUrl;
  const prefix = `/c/${slug}`;

  // Links inside the store still point to /c/<slug>/...: send them to the clean URL.
  if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
    if (METADATA_ROUTE.test(pathname)) return NextResponse.next();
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

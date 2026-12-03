import { timingSafeEqual } from 'node:crypto';

import { getStore } from '@netlify/blobs';

/**
 * Product images stored in Netlify Blobs (same hosting as the site).
 *
 * GET    /media/<key>  public, immutable (keys embed random UUIDs).
 * PUT    /media/<key>  upload; only the PAMPA API, with MEDIA_UPLOAD_SECRET.
 * DELETE /media/<key>  same auth as PUT.
 *
 * A native Netlify Function (not a Next.js route) so the Blobs context is
 * always injected by the platform.
 */
const STORE_NAME = 'product-images';
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const KEY_PATTERN =
  /^products\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg|png)$/;

function keyFrom(request: Request) {
  const path = decodeURIComponent(new URL(request.url).pathname);
  const key = path.replace(/^\/media\//, '');
  return KEY_PATTERN.test(key) ? key : null;
}

function authorized(request: Request) {
  const expected = (process.env.MEDIA_UPLOAD_SECRET ?? '').trim();
  const given = (request.headers.get('x-media-secret') ?? '').trim();
  if (expected.length < 32 || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async (request: Request) => {
  const key = keyFrom(request);
  if (!key) return new Response('Not found', { status: 404 });
  const store = getStore(STORE_NAME);

  if (request.method === 'GET' || request.method === 'HEAD') {
    const blob = await store.getWithMetadata(key, { type: 'arrayBuffer' });
    if (!blob) return new Response('Not found', { status: 404 });
    const contentType =
      typeof blob.metadata.contentType === 'string'
        ? blob.metadata.contentType
        : 'image/webp';
    return new Response(request.method === 'HEAD' ? null : blob.data, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Netlify-CDN-Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (!authorized(request)) {
    // TEMP diagnostic: reveals only whether the secret is set and its length.
    const len = (process.env.MEDIA_UPLOAD_SECRET ?? '').trim().length;
    return new Response(`Unauthorized (configured=${len > 0}, len=${len})`, {
      status: 401,
    });
  }

  if (request.method === 'PUT') {
    const contentType = request.headers.get('content-type') ?? '';
    if (!ALLOWED_TYPES.has(contentType)) {
      return new Response('Invalid type', { status: 415 });
    }
    const body = await request.arrayBuffer();
    if (body.byteLength === 0 || body.byteLength > MAX_BYTES) {
      return new Response('Invalid size', { status: 413 });
    }
    await store.set(key, body, { metadata: { contentType } });
    return Response.json({ key });
  }

  if (request.method === 'DELETE') {
    await store.delete(key);
    return new Response(null, { status: 204 });
  }

  return new Response('Method not allowed', { status: 405 });
};

export const config = { path: '/media/*' };

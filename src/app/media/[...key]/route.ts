import { timingSafeEqual } from 'node:crypto';

import { getStore } from '@netlify/blobs';

/**
 * Product images stored in Netlify Blobs (same hosting as the site).
 *
 * GET    /media/<key>  public, immutable (keys embed a random UUID).
 * PUT    /media/<key>  upload; only the PAMPA API, with MEDIA_UPLOAD_SECRET.
 * DELETE /media/<key>  same auth as PUT.
 */
export const dynamic = 'force-dynamic';

const STORE_NAME = 'product-images';
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const KEY_PATTERN = /^products\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg|png)$/;

type Params = { params: Promise<{ key: string[] }> };

function store() {
  return getStore({ name: STORE_NAME, consistency: 'strong' });
}

async function keyFrom(params: Params['params']) {
  const { key } = await params;
  const joined = key.join('/');
  return KEY_PATTERN.test(joined) ? joined : null;
}

function authorized(request: Request) {
  const expected = process.env.MEDIA_UPLOAD_SECRET;
  const given = request.headers.get('x-media-secret');
  if (!expected || expected.length < 32 || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(_request: Request, { params }: Params) {
  const key = await keyFrom(params);
  if (!key) return new Response('Not found', { status: 404 });
  const blob = await store().getWithMetadata(key, { type: 'arrayBuffer' });
  if (!blob) return new Response('Not found', { status: 404 });
  const contentType =
    typeof blob.metadata.contentType === 'string' ? blob.metadata.contentType : 'image/webp';
  return new Response(blob.data, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Netlify-CDN-Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function PUT(request: Request, { params }: Params) {
  if (!authorized(request)) return new Response('Unauthorized', { status: 401 });
  const key = await keyFrom(params);
  if (!key) return new Response('Invalid key', { status: 400 });
  const contentType = request.headers.get('content-type') ?? '';
  if (!ALLOWED_TYPES.has(contentType)) return new Response('Invalid type', { status: 415 });
  const body = await request.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > MAX_BYTES) {
    return new Response('Invalid size', { status: 413 });
  }
  await store().set(key, body, { metadata: { contentType } });
  return Response.json({ key });
}

export async function DELETE(request: Request, { params }: Params) {
  if (!authorized(request)) return new Response('Unauthorized', { status: 401 });
  const key = await keyFrom(params);
  if (!key) return new Response('Invalid key', { status: 400 });
  await store().delete(key);
  return new Response(null, { status: 204 });
}

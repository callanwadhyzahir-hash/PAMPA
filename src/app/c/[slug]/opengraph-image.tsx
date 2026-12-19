import { ImageResponse } from 'next/og';

import { storeDomainForSlug } from '@/lib/store-domains';

import { fetchStoreCatalog } from './_lib/store-meta';

export const alt = 'Tienda online';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Share card for store links: store name and address, no PAMPA branding. */
export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await fetchStoreCatalog(slug);
  const name = catalog?.displayName?.trim() || slug;
  const domain = storeDomainForSlug(slug);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          background: '#000000',
          color: '#ffffff',
          padding: 72,
        }}
      >
        <div style={{ display: 'flex', fontSize: 120, fontWeight: 800, letterSpacing: -4 }}>{name}</div>
        <div style={{ display: 'flex', marginTop: 24, fontSize: 36, color: '#a3a3a3' }}>
          {domain ?? 'Tienda online'}
        </div>
      </div>
    ),
    size,
  );
}

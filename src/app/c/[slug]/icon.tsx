import { ImageResponse } from 'next/og';

import { fetchStoreCatalog, storeInitial } from './_lib/store-meta';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

/** Store favicon: the store's initial in capitals, white on black. */
export default async function Icon({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await fetchStoreCatalog(slug);
  const letter = storeInitial(catalog?.displayName, slug);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#000000',
          color: '#ffffff',
          borderRadius: 14,
          fontSize: 48,
          fontWeight: 800,
        }}
      >
        {letter}
      </div>
    ),
    size,
  );
}

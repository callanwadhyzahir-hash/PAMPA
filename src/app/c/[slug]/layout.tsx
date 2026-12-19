import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { storeDomainForSlug } from '@/lib/store-domains';

import { fetchStoreCatalog } from './_lib/store-meta';
import { StorefrontLayout } from './_lib/storefront-layout';

/**
 * Store pages carry the store's own name, description and address, so shared
 * links (WhatsApp, Instagram) show the store instead of PAMPA.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const catalog = await fetchStoreCatalog(slug);
  const name = catalog?.displayName?.trim() || slug;
  const description = catalog?.description?.trim() || `Tienda online de ${name}.`;
  const domain = storeDomainForSlug(slug);
  const base = domain ? `https://${domain}` : `https://pampa-erp.com/c/${slug}`;

  return {
    metadataBase: new URL(domain ? `https://${domain}` : 'https://pampa-erp.com'),
    title: { absolute: name, template: `%s · ${name}` },
    description,
    applicationName: name,
    alternates: { canonical: base },
    openGraph: {
      type: 'website',
      locale: 'es_AR',
      url: base,
      siteName: name,
      title: name,
      description,
    },
    twitter: { card: 'summary_large_image', title: name, description },
  };
}

export default function Layout({ children }: { children: ReactNode }) {
  return <StorefrontLayout>{children}</StorefrontLayout>;
}

/**
 * Store brands with their own artwork. A brand replaces the text wordmark with
 * its logo and switches the store to the black and white "mono" look.
 * Logos are white on transparent, so they always sit on the night scenes.
 */
export interface StoreBrand {
  /** Full logo with tagline, for the store opening and the footer. */
  logo: string;
  /** Logo without tagline, for the header. */
  mark: string;
  /** Words that run in the moving band under the opening. */
  ticker: string[];
}

const BRANDS: Record<string, StoreBrand> = {
  valletech: {
    logo: '/brands/valletech/logo.png',
    mark: '/brands/valletech/mark.png',
    ticker: ['Servicio técnico', 'Accesorios', 'Cables', 'Parlantes', 'Cargadores', 'Reparaciones'],
  },
};

export function storeBrand(slug: string | undefined): StoreBrand | null {
  return (slug && BRANDS[slug.toLowerCase()]) || null;
}

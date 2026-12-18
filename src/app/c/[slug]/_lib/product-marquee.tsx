'use client';

import Link from 'next/link';

import { ProductImage } from '@/components/pampa-ui';
import { formatMoney } from '@/lib/format';
import type { StorefrontProduct } from '@/services/storefront/storefront.service';

/** Seconds each product takes to cross, so the speed stays the same with few or many products. */
const SECONDS_PER_PRODUCT = 3.2;

/** Band of products that slides by itself under the store opening; pauses on hover or touch. */
export function ProductMarquee({ slug, products }: { slug: string; products: StorefrontProduct[] }) {
  if (products.length < 4) return null;

  return (
    <section aria-label="Productos" className="store-marquee store-bleed border-b border-border py-6 sm:py-8">
      <div
        className="store-marquee-track"
        style={{ animationDuration: `${Math.round(products.length * SECONDS_PER_PRODUCT)}s` }}
      >
        {[0, 1].map((copy) => (
          <ul key={copy} className="flex shrink-0 gap-3 pr-3 sm:gap-5 sm:pr-5" aria-hidden={copy === 1 ? true : undefined}>
            {products.map((product) => (
              <li key={`${copy}-${product.id}`} className="w-36 shrink-0 sm:w-48">
                <Link
                  href={`/c/${slug}/producto/${product.id}`}
                  tabIndex={copy === 1 ? -1 : undefined}
                  className="group block"
                >
                  <div className="store-tile relative">
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.name}
                      fill
                      sizes="192px"
                      className="aspect-square rounded-none border-0 bg-transparent transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                    />
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm">{product.name}</p>
                  {product.price !== null ? (
                    <p className="text-sm font-semibold tabular-nums">{formatMoney(product.price)}</p>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}

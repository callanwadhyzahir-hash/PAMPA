'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { ProductImage } from '@/components/pampa-ui';
import { formatMoney } from '@/lib/format';
import type { StorefrontCatalog, StorefrontProduct } from '@/services/storefront/storefront.service';

import { buildPerks } from './perks';

function ShowcaseTile({
  slug,
  product,
  large = false,
}: {
  slug: string;
  product: StorefrontProduct;
  large?: boolean;
}) {
  return (
    <Link href={`/c/${slug}/producto/${product.id}`} className="store-tile group flex min-h-0 flex-col">
      <div className={`relative ${large ? 'aspect-square sm:aspect-[2/1] lg:aspect-auto lg:min-h-[380px] lg:flex-1' : 'aspect-square lg:aspect-auto lg:min-h-[170px] lg:flex-1'}`}>
        <ProductImage
          src={product.imageUrl}
          alt={product.name}
          fill
          priority
          sizes={large ? '(min-width: 1024px) 45vw, 100vw' : '(min-width: 1024px) 25vw, 50vw'}
          className="absolute inset-0 aspect-auto size-full rounded-none border-0 bg-transparent transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>
      <div className={large ? 'space-y-1 p-5 pt-0 sm:p-7 sm:pt-0' : 'space-y-1 p-4 pt-0'}>
        <p className={`line-clamp-2 leading-snug font-medium ${large ? 'text-base sm:text-lg' : 'text-sm'}`}>
          {product.name}
        </p>
        {product.price ? (
          <p className="text-sm text-muted-foreground tabular-nums">{formatMoney(product.price)}</p>
        ) : null}
      </div>
    </Link>
  );
}

/** Store opening: name, real selling points and up to three real products. */
export function StoreHero({
  slug,
  catalog,
  products,
}: {
  slug: string;
  catalog: StorefrontCatalog;
  products: StorefrontProduct[];
}) {
  const perks = buildPerks(catalog.checkout);
  const [lead, ...rest] = products;

  return (
    <section className="px-4 pt-6 pb-10 sm:px-6 sm:pt-10 sm:pb-14">
      <div className={`grid gap-8 ${lead ? 'lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-10' : ''}`}>
        <div className="flex flex-col justify-between gap-6 lg:py-2">
          <div>
            <h1 className="text-5xl leading-[0.95] font-semibold break-words text-balance first-letter:uppercase sm:text-6xl">
              {catalog.displayName}
            </h1>
            {catalog.description ? (
              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">{catalog.description}</p>
            ) : null}
            <a
              href="#productos"
              className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-foreground"
            >
              Ver productos <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </div>
          {perks.length > 0 ? (
            <ul className="space-y-3 border-t border-border pt-5">
              {perks.map((perk) => (
                <li key={perk.title} className="flex items-start gap-3 text-sm">
                  <perk.icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <span className="font-medium">{perk.title}</span>
                    <span className="block text-muted-foreground">{perk.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {lead ? (
          <div className={`grid gap-3 sm:gap-4 ${rest.length > 0 ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]' : ''}`}>
            <ShowcaseTile slug={slug} product={lead} large />
            {rest.length > 0 ? (
              <div className={`grid gap-3 sm:gap-4 lg:grid-cols-1 ${rest.length > 1 ? 'grid-cols-2' : ''}`}>
                {rest.map((product) => (
                  <ShowcaseTile key={product.id} slug={slug} product={product} />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

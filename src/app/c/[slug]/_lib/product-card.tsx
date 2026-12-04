'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Plus } from 'lucide-react';

import { ProductImage } from '@/components/pampa-ui';
import { formatMoney } from '@/lib/format';
import type { StorefrontProduct } from '@/services/storefront/storefront.service';

import { useCart } from './cart-context';

const IMAGE_SIZES = '(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw';

function ProductCard({
  slug,
  product,
  priority,
}: {
  slug: string;
  product: StorefrontProduct;
  priority?: boolean;
}) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const href = `/c/${slug}/producto/${product.id}`;
  const variantCount = product.variants?.length ?? 0;
  const canQuickAdd = variantCount === 0 && product.inStock && product.price !== null;

  function quickAdd() {
    add({
      productId: product.id,
      variantId: null,
      variantLabel: null,
      name: product.name,
      imageUrl: product.imageUrl,
      price: product.price,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  }

  return (
    <article className="group flex flex-col">
      <div className="relative overflow-hidden rounded-xl bg-secondary">
        <Link href={href} aria-label={product.name} className="block">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            fill
            priority={priority}
            sizes={IMAGE_SIZES}
            className={`aspect-[4/5] rounded-none border-0 bg-secondary transition-transform duration-500 ease-out group-hover:scale-[1.04] ${
              product.inStock ? '' : 'opacity-60 grayscale'
            }`}
          />
        </Link>

        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
          {!product.inStock ? (
            <span className="rounded-full bg-card/95 px-2.5 py-1 text-[11px] font-medium shadow-sm">
              Sin stock
            </span>
          ) : product.featured ? (
            <span className="rounded-full bg-foreground px-2.5 py-1 text-[11px] font-medium text-background">
              Destacado
            </span>
          ) : product.availability === 'LOW_STOCK' ? (
            <span className="rounded-full bg-card/95 px-2.5 py-1 text-[11px] font-medium text-warning shadow-sm">
              Últimas unidades
            </span>
          ) : null}
        </div>

        {canQuickAdd ? (
          <button
            type="button"
            onClick={quickAdd}
            className="absolute right-2.5 bottom-2.5 flex size-10 items-center justify-center rounded-full bg-card text-foreground shadow-md transition-all duration-200 hover:bg-foreground hover:text-background active:scale-95 md:translate-y-2 md:opacity-0 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100 md:group-hover:translate-y-0 md:group-hover:opacity-100"
            aria-label={`Agregar ${product.name} al carrito`}
          >
            {added ? <Check className="size-4" /> : <Plus className="size-4" />}
          </button>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-1 pt-3">
        <Link
          href={href}
          className="line-clamp-2 text-sm leading-snug text-foreground decoration-1 underline-offset-4 hover:underline"
        >
          {product.name}
        </Link>
        {variantCount > 0 ? (
          <p className="text-xs text-muted-foreground">
            {variantCount} {variantCount === 1 ? 'opción' : 'opciones'}
          </p>
        ) : null}
        <p className="mt-auto pt-1 text-[15px] font-semibold tracking-tight">
          {product.price ? (
            formatMoney(product.price)
          ) : (
            <span className="text-sm font-normal text-muted-foreground">Consultar precio</span>
          )}
        </p>
      </div>
    </article>
  );
}

function ProductCardSkeleton() {
  return (
    <div className="flex flex-col">
      <div className="aspect-[4/5] w-full animate-pulse rounded-xl bg-secondary" />
      <div className="mt-3 h-4 w-4/5 animate-pulse rounded bg-secondary" />
      <div className="mt-2 h-4 w-1/3 animate-pulse rounded bg-secondary" />
    </div>
  );
}

export { ProductCard, ProductCardSkeleton };

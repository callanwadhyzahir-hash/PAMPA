'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Plus, Star } from 'lucide-react';

import { ProductImage } from '@/components/pampa-ui';
import { formatMoney } from '@/lib/format';
import type { StorefrontProduct } from '@/services/storefront/storefront.service';

import { AvailabilityBadge } from './availability-badge';
import { useCart } from './cart-context';

function ProductCard({ slug, product }: { slug: string; product: StorefrontProduct }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const href = `/c/${slug}/producto/${product.id}`;
  const hasVariants = Boolean(product.variants?.length);
  const canQuickAdd = !hasVariants && product.inStock && product.price !== null;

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
    window.setTimeout(() => setAdded(false), 1200);
  }

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-md">
      <Link href={href} className="relative block" aria-label={product.name}>
        <ProductImage
          src={product.imageUrl}
          alt={product.name}
          fill
          className="rounded-none rounded-t-xl border-0 transition-transform duration-300 group-hover:scale-[1.02]"
        />
        {product.featured ? (
          <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
            <Star className="size-3" aria-hidden="true" /> Destacado
          </span>
        ) : null}
        {!product.inStock ? (
          <span className="absolute inset-x-0 bottom-0 bg-background/85 py-1 text-center text-[11px] font-medium text-muted-foreground">
            Sin stock
          </span>
        ) : null}
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <Link href={href} className="line-clamp-2 text-sm font-medium hover:underline">
          {product.name}
        </Link>
        {hasVariants ? (
          <p className="text-[11px] text-muted-foreground">
            {product.variants!.length} opciones
          </p>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          {product.price ? (
            <span className="text-base font-semibold">{formatMoney(product.price)}</span>
          ) : (
            <span className="text-xs text-muted-foreground">Consultar precio</span>
          )}
          {canQuickAdd ? (
            <button
              type="button"
              onClick={quickAdd}
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105 active:scale-95"
              aria-label={`Agregar ${product.name} al carrito`}
            >
              {added ? <Check className="size-4" /> : <Plus className="size-4" />}
            </button>
          ) : (
            <AvailabilityBadge availability={product.availability} />
          )}
        </div>
      </div>
    </div>
  );
}

export { ProductCard };

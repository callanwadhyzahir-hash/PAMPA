'use client';

import Link from 'next/link';
import { ArrowRight, ShoppingBag } from 'lucide-react';

import { formatMoney } from '@/lib/format';

import { useCart } from './cart-context';

/** Floating "ver carrito" bar so the buyer always knows where checkout is. */
function CartBar({ slug }: { slug: string }) {
  const { items, count } = useCart();
  if (count === 0) return null;
  const hasPrices = items.every((item) => item.price !== null);
  const subtotal = items.reduce(
    (sum, item) => sum + (item.price ? Number(item.price) * item.quantity : 0),
    0,
  );
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-4 sm:pb-6">
      <Link
        href={`/c/${slug}/carrito`}
        className="pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-3 rounded-full bg-foreground py-2 pr-2 pl-5 text-background shadow-xl shadow-black/15 transition-transform hover:-translate-y-0.5"
      >
        <span className="flex items-center gap-2.5 text-sm">
          <ShoppingBag className="size-4" aria-hidden="true" />
          <span>
            {count} {count === 1 ? 'producto' : 'productos'}
            {hasPrices ? <span className="font-semibold"> · {formatMoney(subtotal)}</span> : null}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-background px-4 py-2 whitespace-nowrap text-sm font-medium text-foreground">
          Ver carrito <ArrowRight className="size-4" aria-hidden="true" />
        </span>
      </Link>
    </div>
  );
}

export { CartBar };

'use client';

import Link from 'next/link';
import { ShoppingCart } from 'lucide-react';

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
    <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-4">
      <Link
        href={`/c/${slug}/carrito`}
        className="mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-foreground px-4 py-3 text-background shadow-lg transition-transform hover:scale-[1.01]"
      >
        <span className="flex items-center gap-2 text-sm font-medium">
          <ShoppingCart className="size-4" aria-hidden="true" />
          {count} {count === 1 ? 'producto' : 'productos'}
        </span>
        <span className="text-sm font-semibold">
          {hasPrices ? `${formatMoney(subtotal)} · ` : ''}Ver carrito →
        </span>
      </Link>
    </div>
  );
}

export { CartBar };

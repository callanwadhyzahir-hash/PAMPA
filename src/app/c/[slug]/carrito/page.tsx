'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react';

import { ProductImage } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/format';

import { cartItemHref, lineMax, useCart } from '../_lib/cart-context';
import { useCatalog } from '../_lib/catalog-context';

export default function StorefrontCartPage() {
  const router = useRouter();
  const params = useParams<{ slug: string }>();
  const { catalog } = useCatalog();
  const { items, setQuantity, remove } = useCart();

  const subtotal = items.reduce(
    (sum, item) => sum + (item.price ? Number(item.price) * item.quantity : 0),
    0,
  );
  const hasPrices = items.every((item) => item.price !== null);
  const freeFrom = catalog?.checkout?.delivery.freeShippingFrom ?? null;
  const minOrder = catalog?.checkout?.minOrderAmount ?? null;
  const belowMinimum = hasPrices && minOrder !== null && subtotal < minOrder;

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 pt-16 text-center">
        <ShoppingBag className="size-10 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Tu carrito está vacío.</p>
        <Button type="button" onClick={() => router.push(`/c/${params.slug}`)}>
          Ver catálogo
        </Button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 px-4 pt-6 pb-28 sm:px-6 md:gap-10 md:pt-10 md:grid-cols-[minmax(0,1fr)_320px] md:pb-0">
      <div className="space-y-4">
        <h1 className="text-3xl font-semibold sm:text-4xl">Tu carrito</h1>
        <div className="divide-y divide-border border-y border-border">
          {items.map((item) => (
            <div key={`${item.productId}:${item.variantId ?? ''}`} className="flex items-center gap-4 py-4">
              <Link href={cartItemHref(params.slug, item)}>
                <ProductImage src={item.imageUrl} alt={item.name} size="md" className="store-tile size-20 border-0 sm:size-24" />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-medium">
                  {item.name}
                  {item.variantLabel ? (
                    <span className="text-muted-foreground"> · {item.variantLabel}</span>
                  ) : null}
                </p>
                {item.price ? (
                  <p className="text-xs text-muted-foreground">{formatMoney(item.price)} c/u</p>
                ) : null}
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex items-center rounded-lg border border-border">
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center"
                      onClick={() => setQuantity(item.productId, item.variantId, item.quantity - 1)}
                      aria-label="Restar"
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span className="w-7 text-center text-xs font-medium">{item.quantity}</span>
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center disabled:opacity-40"
                      onClick={() => setQuantity(item.productId, item.variantId, item.quantity + 1)}
                      disabled={item.quantity >= lineMax(item)}
                      aria-label="Sumar"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="flex size-8 items-center justify-center text-muted-foreground hover:text-destructive"
                    onClick={() => remove(item.productId, item.variantId)}
                    aria-label="Quitar"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
              {item.price ? (
                <span className="shrink-0 text-sm font-medium">
                  {formatMoney(Number(item.price) * item.quantity)}
                </span>
              ) : null}
            </div>
          ))}
        </div>
        <Link href={`/c/${params.slug}`} className="inline-block text-sm text-primary hover:underline">
          ← Seguir comprando
        </Link>
      </div>

      <aside className="h-fit space-y-3 rounded-2xl bg-secondary p-5 md:sticky md:top-24">
        {hasPrices ? (
          <div className="flex justify-between text-base font-semibold">
            <span>Subtotal</span>
            <span>{formatMoney(subtotal)}</span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Algunos productos no muestran precio: el comercio te lo confirma.
          </p>
        )}
        {freeFrom && hasPrices ? (
          <FreeShippingProgress subtotal={subtotal} freeFrom={freeFrom} />
        ) : null}
        <p className="text-xs text-muted-foreground">El envío se calcula en el siguiente paso.</p>
        {belowMinimum ? (
          <p className="text-sm text-destructive">
            La compra mínima es de {formatMoney(minOrder)}. Te faltan{' '}
            {formatMoney(minOrder - subtotal)}.
          </p>
        ) : null}
        <Button
          type="button"
          variant="lime"
          className="hidden h-11 w-full md:inline-flex"
          disabled={belowMinimum}
          onClick={() => router.push(`/c/${params.slug}/checkout`)}
        >
          Continuar compra
        </Button>
      </aside>

      {/* Phones: the next step is always one thumb away. */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-border bg-background/95 p-3 backdrop-blur-md md:hidden">
        {hasPrices ? (
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-muted-foreground">Subtotal</p>
            <p className="truncate text-base font-semibold">{formatMoney(subtotal)}</p>
          </div>
        ) : null}
        <Button
          type="button"
          variant="lime"
          className="h-12 flex-1 rounded-full"
          disabled={belowMinimum}
          onClick={() => router.push(`/c/${params.slug}/checkout`)}
        >
          Continuar compra
        </Button>
      </div>
    </div>
  );
}

function FreeShippingProgress({ subtotal, freeFrom }: { subtotal: number; freeFrom: number }) {
  const missing = Math.max(0, freeFrom - subtotal);
  const percent = Math.min(100, Math.round((subtotal / freeFrom) * 100));
  return (
    <div className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-xs font-medium">
        <Truck className="size-3.5 text-primary" aria-hidden="true" />
        {missing > 0
          ? `Te faltan ${formatMoney(missing)} para tener envío gratis`
          : '¡Tenés envío gratis!'}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-background">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

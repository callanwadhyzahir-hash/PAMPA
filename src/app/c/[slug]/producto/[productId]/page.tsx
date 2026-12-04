'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Check, ChevronRight, CreditCard, Minus, Plus, Share2, ShoppingBag, Store, Truck } from 'lucide-react';

import { ErrorState, ProductImage } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { storefrontService, type StorefrontProduct } from '@/services/storefront/storefront.service';

import { MAX_CART_QUANTITY, useCart } from '../../_lib/cart-context';
import { AvailabilityBadge } from '../../_lib/availability-badge';
import { useCatalog } from '../../_lib/catalog-context';
import { formatMoney } from '@/lib/format';

export default function StorefrontProductPage() {
  const router = useRouter();
  const params = useParams<{ slug: string; productId: string }>();
  const { add } = useCart();
  const [shared, setShared] = useState(false);

  const [product, setProduct] = useState<StorefrontProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setNotFound(false);
      storefrontService
        .getProduct(params.slug, params.productId)
        .then((result) => {
          if (!active) return;
          setProduct(result);
          const firstInStock = result.variants?.find((variant) => variant.inStock);
          setSelectedVariantId(firstInStock?.id ?? result.variants?.[0]?.id ?? null);
        })
        .catch(() => {
          if (active) setNotFound(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [params.slug, params.productId]);

  const hasVariants = Boolean(product?.variants?.length);
  const selectedVariant = product?.variants?.find((variant) => variant.id === selectedVariantId) ?? null;
  const outOfStock = hasVariants
    ? !selectedVariant || !selectedVariant.inStock
    : product?.availability === 'OUT_OF_STOCK';

  async function handleShare() {
    if (!product) return;
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        window.setTimeout(() => setShared(false), 1500);
      }
    } catch {
      // Share sheet dismissed — nothing to do.
    }
  }

  function handleBuyNow() {
    if (handleAdd()) router.push(`/c/${params.slug}/checkout`);
  }

  function handleAdd() {
    if (!product) return false;
    if (hasVariants && !selectedVariant) return false;
    add(
      {
        productId: product.id,
        variantId: selectedVariant?.id ?? null,
        variantLabel: selectedVariant?.label ?? null,
        name: product.name,
        imageUrl: product.imageUrl,
        price: product.price,
      },
      quantity,
    );
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
    return true;
  }

  if (loading) {
    return (
      <div className="grid gap-8 px-4 pt-6 sm:px-6 md:grid-cols-2 md:gap-12 md:pt-10" aria-hidden="true">
        <div className="aspect-[4/5] w-full animate-pulse rounded-2xl bg-secondary" />
        <div className="space-y-4 pt-2">
          <div className="h-3 w-24 animate-pulse rounded bg-secondary" />
          <div className="h-8 w-4/5 animate-pulse rounded bg-secondary" />
          <div className="h-7 w-32 animate-pulse rounded bg-secondary" />
          <div className="h-24 w-full animate-pulse rounded-xl bg-secondary" />
        </div>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <ErrorState
        title="Producto no disponible"
        description="Puede que ya no esté publicado o se haya agotado."
        action={
          <Button variant="lime" className="rounded-full" onClick={() => router.push(`/c/${params.slug}`)}>
            Volver a la tienda
          </Button>
        }
      />
    );
  }

  const actions = outOfStock ? (
    <Button type="button" disabled className="h-12 w-full rounded-full">
      {hasVariants && !selectedVariant ? 'Elegí una opción' : 'Sin stock'}
    </Button>
  ) : (
    <div className="flex items-center gap-2 sm:gap-3">
      <div className="flex h-12 shrink-0 items-center rounded-full border border-border bg-card">
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-full text-foreground disabled:opacity-30"
          onClick={() => setQuantity((value) => Math.max(1, value - 1))}
          disabled={quantity <= 1}
          aria-label="Restar"
        >
          <Minus className="size-4" />
        </button>
        <span className="w-6 text-center text-sm font-medium tabular-nums">{quantity}</span>
        <button
          type="button"
          className="flex size-11 items-center justify-center rounded-full text-foreground disabled:opacity-30"
          onClick={() => setQuantity((value) => Math.min(MAX_CART_QUANTITY, value + 1))}
          disabled={quantity >= MAX_CART_QUANTITY}
          aria-label="Sumar"
        >
          <Plus className="size-4" />
        </button>
      </div>
      <Button
        type="button"
        variant={product.price ? 'outline' : 'lime'}
        className="h-12 flex-1 rounded-full bg-card"
        onClick={() => handleAdd()}
      >
        {added ? <Check className="size-4" /> : <ShoppingBag className="size-4" />}
        {added ? 'Agregado' : 'Agregar'}
      </Button>
      {product.price ? (
        <Button type="button" variant="lime" className="h-12 flex-1 rounded-full" onClick={handleBuyNow}>
          Comprar
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="px-4 pt-4 pb-32 sm:px-6 md:pt-8 md:pb-0">
      <div className="mb-4 flex items-center justify-between gap-3 md:mb-8">
        <nav aria-label="Ruta" className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Link href={`/c/${params.slug}`} className="shrink-0 hover:text-foreground">
            Inicio
          </Link>
          {product.category ? (
            <>
              <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
              <span className="shrink-0">{product.category.name}</span>
            </>
          ) : null}
          <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate text-foreground">{product.name}</span>
        </nav>
        <button
          type="button"
          onClick={() => void handleShare()}
          className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Share2 className="size-3.5" aria-hidden="true" /> {shared ? 'Link copiado' : 'Compartir'}
        </button>
      </div>

      <div className="grid gap-8 md:grid-cols-2 md:gap-12 lg:gap-16">
        <div className="md:sticky md:top-28 md:self-start">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            fill
            priority
            expandable
            sizes="(min-width: 768px) 50vw, 100vw"
            className="aspect-[4/5] rounded-2xl border-0 bg-secondary"
          />
        </div>

        <div className="space-y-7">
          <div className="space-y-3">
            {product.category ? (
              <p className="text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">
                {product.category.name}
              </p>
            ) : null}
            <h1 className="font-display text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              {product.name}
            </h1>
            {product.price ? (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-2xl font-semibold tracking-tight sm:text-3xl">{formatMoney(product.price)}</p>
                <p className="text-xs text-muted-foreground">IVA incluido</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Consultar precio</p>
            )}
            {!hasVariants ? <AvailabilityBadge availability={product.availability} /> : null}
          </div>

          {hasVariants ? (
            <div className="space-y-3">
              <p className="text-sm font-medium">
                Opción{selectedVariant ? <span className="font-normal text-muted-foreground">: {selectedVariant.label}</span> : null}
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants!.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    disabled={!variant.inStock}
                    aria-pressed={variant.id === selectedVariantId}
                    onClick={() => setSelectedVariantId(variant.id)}
                    className={`h-11 min-w-11 rounded-full border px-4 text-sm transition-colors disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 ${
                      variant.id === selectedVariantId
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-card text-foreground hover:border-foreground/50'
                    }`}
                  >
                    {variant.label}
                  </button>
                ))}
              </div>
              {selectedVariant ? (
                <AvailabilityBadge availability={selectedVariant.availability} />
              ) : (
                <p className="text-xs text-muted-foreground">Elegí una opción para continuar.</p>
              )}
            </div>
          ) : null}

          <div className="hidden md:block">{actions}</div>

          <PurchaseInfo />

          {product.description ? (
            <div className="space-y-2 border-t border-border pt-6">
              <h2 className="text-sm font-semibold">Descripción</h2>
              <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                {product.description}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-3 backdrop-blur-md md:hidden">
        {actions}
      </div>
    </div>
  );
}

function PurchaseInfo() {
  const { catalog } = useCatalog();
  const checkout = catalog?.checkout;
  if (!checkout) return null;
  const mp = checkout.paymentMethods.find((m) => m.method === 'MERCADOPAGO');
  const discount = Math.max(0, ...checkout.paymentMethods.map((m) => m.discountPercent));
  const rows = [
    mp
      ? {
          icon: CreditCard,
          text: `Tarjetas, débito, dinero en cuenta o efectivo con Mercado Pago${
            mp.maxInstallments && mp.maxInstallments > 1 ? ` · hasta ${mp.maxInstallments} cuotas` : ''
          }`,
        }
      : null,
    discount > 0 ? { icon: CreditCard, text: `${discount}% off pagando por transferencia o efectivo` } : null,
    checkout.delivery.nationwide || checkout.delivery.localDelivery
      ? {
          icon: Truck,
          text: `${checkout.delivery.nationwide ? 'Envíos a todo el país' : 'Envío a domicilio en la zona'}${
            checkout.delivery.freeShippingFrom
              ? ` · gratis desde ${formatMoney(checkout.delivery.freeShippingFrom)}`
              : ''
          }`,
        }
      : null,
    checkout.delivery.pickup
      ? {
          icon: Store,
          text: `Retiro sin cargo${checkout.delivery.pickup.address ? ` en ${checkout.delivery.pickup.address}` : ''}`,
        }
      : null,
  ].filter((row): row is { icon: typeof Truck; text: string } => row !== null);
  if (rows.length === 0) return null;
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-card text-sm">
      {rows.map((row) => (
        <li key={row.text} className="flex items-start gap-3 px-4 py-3.5">
          <row.icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="text-muted-foreground">{row.text}</span>
        </li>
      ))}
    </ul>
  );
}

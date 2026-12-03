'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CreditCard, Minus, Plus, Share2, ShoppingCart, Store, Truck } from 'lucide-react';

import { ErrorState, LoadingState, ProductImage } from '@/components/pampa-ui';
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

  if (loading) return <LoadingState label="Cargando producto" />;

  if (notFound || !product) {
    return (
      <ErrorState
        title="Producto no disponible"
        description="Puede que ya no esté publicado o se haya agotado."
        action={
          <Button onClick={() => router.push(`/c/${params.slug}`)}>Volver al catálogo</Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4 px-4 pt-4 pb-28">
      <div className="flex items-center justify-between">
        <Button type="button" variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="size-4" /> Volver
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => void handleShare()}>
          <Share2 className="size-4" /> {shared ? 'Link copiado' : 'Compartir'}
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
      <ProductImage
        src={product.imageUrl}
        alt={product.name}
        fill
        className="aspect-square rounded-2xl"
      />

      <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-lg font-semibold">{product.name}</h1>
          <AvailabilityBadge availability={product.availability} />
        </div>
        {product.category ? (
          <p className="text-xs text-muted-foreground">{product.category.name}</p>
        ) : null}
        {product.price ? (
          <div>
            <p className="text-2xl font-semibold">{formatMoney(product.price)}</p>
            <p className="text-xs text-muted-foreground">IVA incluido</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Consultar precio</p>
        )}
        {product.description ? (
          <p className="whitespace-pre-line text-sm text-muted-foreground">
            {product.description}
          </p>
        ) : null}
      </div>

      {hasVariants ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Elegí una opción</p>
          <div className="flex flex-wrap gap-2">
            {product.variants!.map((variant) => (
              <button
                key={variant.id}
                type="button"
                disabled={!variant.inStock}
                onClick={() => setSelectedVariantId(variant.id)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  variant.id === selectedVariantId
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-background text-foreground'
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

      <PurchaseInfo />
      </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-5xl border-t border-border bg-background p-4">
        {outOfStock ? (
          <Button type="button" disabled className="w-full">
            {hasVariants && !selectedVariant ? 'Elegí una opción' : 'Sin stock'}
          </Button>
        ) : (
          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-lg border border-border">
              <button
                type="button"
                className="flex size-10 items-center justify-center text-foreground disabled:opacity-40"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                disabled={quantity <= 1}
                aria-label="Restar"
              >
                <Minus className="size-4" />
              </button>
              <span className="w-8 text-center text-sm font-medium">{quantity}</span>
              <button
                type="button"
                className="flex size-10 items-center justify-center text-foreground disabled:opacity-40"
                onClick={() => setQuantity((value) => Math.min(MAX_CART_QUANTITY, value + 1))}
                disabled={quantity >= MAX_CART_QUANTITY}
                aria-label="Sumar"
              >
                <Plus className="size-4" />
              </button>
            </div>
            <Button type="button" variant="outline" className="flex-1" onClick={() => handleAdd()}>
              <ShoppingCart className="size-4" />
              {added ? 'Agregado ✓' : 'Agregar'}
            </Button>
            {product.price ? (
              <Button type="button" variant="lime" className="flex-1" onClick={handleBuyNow}>
                Comprar ahora
              </Button>
            ) : null}
          </div>
        )}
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
    <ul className="space-y-2 rounded-xl border border-border p-3 text-sm">
      {rows.map((row) => (
        <li key={row.text} className="flex items-start gap-2">
          <row.icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="text-muted-foreground">{row.text}</span>
        </li>
      ))}
    </ul>
  );
}

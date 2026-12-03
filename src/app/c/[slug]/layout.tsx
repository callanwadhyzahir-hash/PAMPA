'use client';

import { type ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { CreditCard, MessageCircle, ShoppingCart, Store, Truck } from 'lucide-react';

import { useStickyDocumentTitle } from '@/hooks/use-document-title';
import { formatMoney } from '@/lib/format';
import { buildWhatsAppUrl, normalizeWhatsappDigits } from '@/lib/whatsapp';

import { CartProvider, useCart } from './_lib/cart-context';
import { CatalogProvider, useCatalog } from './_lib/catalog-context';

function StorefrontHeader({ slug }: { slug: string }) {
  const { catalog } = useCatalog();
  const { count } = useCart();

  useStickyDocumentTitle(
    catalog?.displayName ? `${catalog.displayName} · Catálogo` : null,
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
        <Link href={`/c/${slug}`} className="flex min-w-0 items-center gap-2">
          {catalog?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- external merchant logo, arbitrary host
            <img
              src={catalog.logoUrl}
              alt={catalog.displayName}
              className="size-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Store className="size-4" aria-hidden="true" />
            </span>
          )}
          <span className="truncate font-semibold">{catalog?.displayName ?? 'Catálogo'}</span>
        </Link>
        <Link
          href={`/c/${slug}/carrito`}
          className="relative flex size-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-secondary"
          aria-label={`Carrito, ${count} artículo${count === 1 ? '' : 's'}`}
        >
          <ShoppingCart className="size-5" aria-hidden="true" />
          {count > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 flex size-4.5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
              {count > 9 ? '9+' : count}
            </span>
          ) : null}
        </Link>
      </div>
    </header>
  );
}

function StorefrontFooter() {
  const { catalog } = useCatalog();
  const checkout = catalog?.checkout;
  const online = checkout?.paymentMethods.some((m) => m.method === 'MERCADOPAGO');
  const whatsapp = normalizeWhatsappDigits(catalog?.whatsapp);

  return (
    <footer className="border-t border-border">
      {checkout ? (
        <div className="mx-auto grid max-w-5xl gap-3 px-4 py-5 text-xs text-muted-foreground sm:grid-cols-3">
          <div className="flex items-start gap-2">
            <CreditCard className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden="true" />
            <span>
              {online
                ? 'Pagá con tarjeta de crédito, débito, dinero en cuenta o efectivo con Mercado Pago.'
                : 'Coordinás el pago directamente con el comercio.'}
            </span>
          </div>
          <div className="flex items-start gap-2">
            <Truck className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden="true" />
            <span>
              {checkout.delivery.nationwide
                ? 'Envíos a todo el país.'
                : checkout.delivery.localDelivery
                  ? 'Envío a domicilio en la zona.'
                  : 'Retiro en el local.'}
              {checkout.delivery.freeShippingFrom
                ? ` Envío gratis desde ${formatMoney(checkout.delivery.freeShippingFrom)}.`
                : ''}
            </span>
          </div>
          {whatsapp ? (
            <a
              href={buildWhatsAppUrl(whatsapp, `Hola ${catalog?.displayName ?? ''}, tengo una consulta.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-2 hover:text-foreground"
            >
              <MessageCircle className="mt-0.5 size-4 shrink-0 text-foreground" aria-hidden="true" />
              <span>¿Dudas? Escribinos por WhatsApp.</span>
            </a>
          ) : null}
        </div>
      ) : null}
      <p className="px-4 pb-6 pt-2 text-center text-xs text-muted-foreground">
        Tienda online gestionada con PAMPA
      </p>
    </footer>
  );
}

export default function StorefrontLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  return (
    <CatalogProvider slug={slug}>
      <CartProvider slug={slug}>
        <div className="flex min-h-full flex-col bg-background">
          <StorefrontHeader slug={slug} />
          <main className="mx-auto w-full max-w-5xl flex-1 pb-10">{children}</main>
          <StorefrontFooter />
        </div>
      </CartProvider>
    </CatalogProvider>
  );
}

'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Mail, MessageCircle, ShoppingBag } from 'lucide-react';

import { useStickyDocumentTitle } from '@/hooks/use-document-title';
import { storeDomainForSlug } from '@/lib/store-domains';
import { buildWhatsAppUrl, normalizeWhatsappDigits } from '@/lib/whatsapp';

import { CartProvider, useCart } from './cart-context';
import { CatalogProvider, useCatalog } from './catalog-context';
import { storeBrand } from './brand';
import { buildPerks } from './perks';
import { Wordmark } from './wordmark';
import { WhatsappBubble } from './whatsapp-bubble';

function StoreMark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const { catalog } = useCatalog();
  const name = catalog?.displayName ?? '';
  const box = size === 'lg' ? 'size-12 text-lg' : 'size-9 text-sm';
  if (catalog?.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- external merchant logo, arbitrary host
      <img
        src={catalog.logoUrl}
        alt={name}
        className={`${box} shrink-0 rounded-full border border-border object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${box} flex shrink-0 items-center justify-center rounded-full bg-foreground font-semibold uppercase text-background`}
    >
      {name.trim().charAt(0) || '·'}
    </span>
  );
}

function AnnouncementBar() {
  const { catalog } = useCatalog();
  const perks = buildPerks(catalog?.checkout).slice(0, 2);
  if (perks.length === 0) return null;
  if (catalog?.showDevices) {
    return (
      <div className="bg-secondary">
        <p className="mx-auto flex max-w-[980px] items-center justify-center gap-x-6 truncate px-4 py-3 text-center text-xs sm:text-sm">
          {perks.map((perk, index) => (
            <span key={perk.title} className={index > 0 ? 'hidden sm:inline' : undefined}>
              {perk.title}
            </span>
          ))}
        </p>
      </div>
    );
  }
  return (
    <div className="bg-primary text-primary-foreground">
      <p className="mx-auto flex max-w-6xl items-center justify-center gap-x-6 truncate px-4 py-2 text-center text-xs font-medium">
        {perks.map((perk, index) => (
          <span key={perk.title} className={index > 0 ? 'hidden sm:inline' : undefined}>
            {perk.title}
          </span>
        ))}
      </p>
    </div>
  );
}

function StorefrontHeader({ slug }: { slug: string }) {
  const { catalog } = useCatalog();
  const { count } = useCart();
  const whatsapp = normalizeWhatsappDigits(catalog?.whatsapp);

  useStickyDocumentTitle(catalog?.displayName ? `${catalog.displayName} · Tienda online` : null);

  if (catalog?.showDevices) {
    return (
      <header className="sticky top-0 z-40 bg-[rgb(251_251_253/0.8)] backdrop-blur-xl backdrop-saturate-[1.8]">
        <nav className="mx-auto flex h-12 max-w-[1024px] items-center justify-between gap-4 px-4 text-xs text-foreground/80 sm:px-6">
          <Link href={`/c/${slug}`} className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
            {catalog.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- external merchant logo
              <img src={catalog.logoUrl} alt="" className="size-6 rounded-full object-cover" />
            ) : null}
            <span className="truncate text-sm">{catalog.displayName}</span>
          </Link>
          <div className="flex items-center gap-5 sm:gap-7">
            <Link href={`/c/${slug}#productos`} className="hidden hover:text-foreground sm:inline">
              Comprar
            </Link>
            {catalog.tradeInEnabled ? (
              <Link href={`/c/${slug}/plan-canje`} className="hidden hover:text-foreground sm:inline">
                Plan canje
              </Link>
            ) : null}
            {whatsapp ? (
              <a
                href={buildWhatsAppUrl(whatsapp, `Hola ${catalog.displayName}, tengo una consulta.`)}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden hover:text-foreground sm:inline"
              >
                Ayuda
              </a>
            ) : null}
            <Link
              href={`/c/${slug}/carrito`}
              className="relative flex items-center hover:text-foreground"
              aria-label={`Bolsa, ${count} artículo${count === 1 ? '' : 's'}`}
            >
              <ShoppingBag className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
              {count > 0 ? (
                <span className="absolute -right-2 -bottom-1.5 flex size-4 items-center justify-center rounded-full bg-foreground text-[10px] font-semibold text-background">
                  {count > 9 ? '9+' : count}
                </span>
              ) : null}
            </Link>
          </div>
        </nav>
      </header>
    );
  }

  const brand = storeBrand(slug);

  return (
    <header className="store-night sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6">
        <Link href={`/c/${slug}`} className="flex min-w-0 items-center gap-3">
          {brand ? (
            // eslint-disable-next-line @next/next/no-img-element -- static brand artwork, sized by height
            <img src={brand.mark} alt={catalog?.displayName ?? ''} className="brand-mark h-5 w-auto sm:h-6" />
          ) : (
            <>
              <StoreMark />
              <span className="truncate font-display text-lg sm:text-xl">
                <Wordmark name={catalog?.displayName ?? ''} />
              </span>
            </>
          )}
        </Link>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <Link
            href={`/c/${slug}#productos`}
            className="hidden rounded-full px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:block"
          >
            Productos
          </Link>
          {catalog?.tradeInEnabled ? (
            <Link
              href={`/c/${slug}/plan-canje`}
              className="hidden rounded-full px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:block"
            >
              Plan canje
            </Link>
          ) : null}
          {whatsapp ? (
            <a
              href={buildWhatsAppUrl(whatsapp, `Hola ${catalog?.displayName ?? ''}, tengo una consulta.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-2 rounded-full px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:flex"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Ayuda
            </a>
          ) : null}
          <Link
            href={`/c/${slug}/carrito`}
            className="relative flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-colors hover:bg-secondary"
            aria-label={`Carrito, ${count} artículo${count === 1 ? '' : 's'}`}
          >
            <ShoppingBag className="size-5" aria-hidden="true" />
            <span className="hidden sm:inline">Carrito</span>
            {count > 0 ? (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1.5 text-[11px] font-semibold text-background">
                {count > 99 ? '99+' : count}
              </span>
            ) : null}
          </Link>
        </div>
      </div>
    </header>
  );
}

function StorefrontFooter({ slug }: { slug: string }) {
  const { catalog } = useCatalog();
  const perks = buildPerks(catalog?.checkout);
  const whatsapp = normalizeWhatsappDigits(catalog?.whatsapp);
  const brand = catalog?.showDevices ? null : storeBrand(slug);

  return (
    <footer className={`mt-16 border-t border-border ${catalog?.showDevices ? 'bg-secondary text-xs' : 'store-night'}`}>
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Link href={`/c/${slug}`} className="flex items-center gap-3">
            {brand ? (
              // eslint-disable-next-line @next/next/no-img-element -- static brand artwork, sized by width
              <img src={brand.logo} alt={catalog?.displayName ?? ''} className="h-auto w-64 max-w-full" />
            ) : (
              <>
                <StoreMark />
                <span className="font-display text-2xl">
                  <Wordmark name={catalog?.displayName ?? ''} />
                </span>
              </>
            )}
          </Link>
          {catalog?.description ? (
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              {catalog.description}
            </p>
          ) : null}
        </div>

        {perks.length > 0 ? (
          <div className="space-y-3">
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              Comprá tranquilo
            </h2>
            <ul className="space-y-2.5 text-sm">
              {perks.map((perk) => (
                <li key={perk.title} className="flex items-start gap-2.5">
                  <perk.icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{perk.title}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {whatsapp || catalog?.contactEmail ? (
          <div className="space-y-3">
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              Contacto
            </h2>
            <ul className="space-y-2.5 text-sm">
              {whatsapp ? (
                <li>
                  <a
                    href={buildWhatsAppUrl(whatsapp, `Hola ${catalog?.displayName ?? ''}, tengo una consulta.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 hover:underline"
                  >
                    <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
                    WhatsApp
                  </a>
                </li>
              ) : null}
              {catalog?.contactEmail ? (
                <li>
                  <a
                    href={`mailto:${catalog.contactEmail}`}
                    className="flex items-center gap-2.5 break-all hover:underline"
                  >
                    <Mail className="size-4 shrink-0" aria-hidden="true" />
                    {catalog.contactEmail}
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </div>
      <div className="border-t border-border">
        <p className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-6">
          <span>
            © {new Date().getFullYear()} {catalog?.displayName ?? ''}
          </span>
          {storeDomainForSlug(slug) ? null : <span>Tienda online con PAMPA</span>}
        </p>
      </div>
    </footer>
  );
}

/**
 * Puts the storefront palette on <body> too, so overscroll areas and portals
 * (image zoom, dialogs) match the store instead of the ERP's dark theme.
 */
function useStorefrontBody() {
  useEffect(() => {
    document.body.classList.add('storefront');
    return () => document.body.classList.remove('storefront');
  }, []);
}

function StorefrontShell({ slug, children }: { slug: string; children: ReactNode }) {
  const { catalog } = useCatalog();
  const apple = Boolean(catalog?.showDevices);
  const mono = !apple && Boolean(storeBrand(slug));
  useEffect(() => {
    if (!apple) return;
    document.body.classList.add('storefront-apple');
    return () => document.body.classList.remove('storefront-apple');
  }, [apple]);
  useEffect(() => {
    if (!mono) return;
    document.body.classList.add('storefront-mono');
    return () => document.body.classList.remove('storefront-mono');
  }, [mono]);

  return (
    <div className={`storefront flex min-h-screen flex-col overflow-x-clip antialiased ${apple ? 'storefront-apple' : ''} ${mono ? 'storefront-mono' : ''}`}>
      {apple ? null : <AnnouncementBar />}
      <StorefrontHeader slug={slug} />
      <main className={`mx-auto w-full flex-1 ${apple ? 'max-w-[1280px]' : 'max-w-7xl'}`}>{children}</main>
      <StorefrontFooter slug={slug} />
      <WhatsappBubble slug={slug} />
    </div>
  );
}

export function StorefrontLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  useStorefrontBody();

  return (
    <CatalogProvider slug={slug}>
      <CartProvider slug={slug}>
        <StorefrontShell slug={slug}>{children}</StorefrontShell>
      </CartProvider>
    </CatalogProvider>
  );
}

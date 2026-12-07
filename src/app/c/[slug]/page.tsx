'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, ChevronDown, PackageX, RefreshCw, Search, SearchX, Store } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  storefrontService,
  type ProductSort,
  type StorefrontCategory,
  type StorefrontDevice,
  type StorefrontProduct,
} from '@/services/storefront/storefront.service';

import { useCatalog } from './_lib/catalog-context';
import { CartBar } from './_lib/cart-bar';
import { DeviceCard } from './_lib/device-card';
import { ACCESSORIES_ANCHOR, AppleStoreHome, categoryAnchor, groupByCategory, modelAnchor } from './_lib/apple-home';
import { buildPerks } from './_lib/perks';
import { ProductCard, ProductCardSkeleton } from './_lib/product-card';

const SORT_LABEL: Record<ProductSort, string> = {
  relevance: 'Destacados',
  price_asc: 'Menor precio',
  price_desc: 'Mayor precio',
  name: 'Nombre (A-Z)',
  newest: 'Más nuevos',
};

const GRID = 'grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4';

function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className={GRID} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}

export default function StorefrontHomePage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { catalog, loading: catalogLoading, notFound } = useCatalog();

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sort, setSort] = useState<ProductSort>('relevance');
  const [categories, setCategories] = useState<StorefrontCategory[]>([]);
  const [products, setProducts] = useState<StorefrontProduct[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [devices, setDevices] = useState<StorefrontDevice[]>([]);

  useEffect(() => {
    if (!catalog?.showDevices) return;
    const timer = window.setTimeout(() => void storefrontService.listDevices(slug).then(setDevices).catch(() => undefined), 0);
    return () => window.clearTimeout(timer);
  }, [catalog, slug]);

  useEffect(() => {
    if (!catalog) return;
    const timer = window.setTimeout(() => void storefrontService.listCategories(slug).then(setCategories).catch(() => undefined), 0);
    return () => window.clearTimeout(timer);
  }, [catalog, slug]);

  useEffect(() => {
    if (!catalog) return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      storefrontService
        .listProducts(slug, {
          search: search.trim() || undefined,
          categoryId: categoryId || undefined,
          page: 1,
          sort,
        })
        .then((result) => {
          setProducts(result.items);
          setPage(1);
          setPages(result.pagination.pages);
          setTotal(result.pagination.total);
        })
        .catch(() => setProducts([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [catalog, slug, search, categoryId, sort]);

  async function loadMore() {
    const next = page + 1;
    setLoadingMore(true);
    try {
      const result = await storefrontService.listProducts(slug, {
        search: search.trim() || undefined,
        categoryId: categoryId || undefined,
        page: next,
        sort,
      });
      setProducts((current) => [...current, ...result.items]);
      setPage(next);
    } finally {
      setLoadingMore(false);
    }
  }

  if (catalogLoading) {
    return (
      <div className="space-y-10 px-4 pt-10 sm:px-6">
        <div className="space-y-3">
          <div className="h-9 w-64 max-w-full animate-pulse rounded-md bg-secondary" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-secondary" />
        </div>
        <ProductGridSkeleton />
      </div>
    );
  }

  if (notFound || !catalog) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-secondary">
          <Store className="size-6 text-muted-foreground" aria-hidden="true" />
        </span>
        <h1 className="font-display text-xl font-semibold tracking-tight">Tienda no disponible</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Este enlace no existe o el negocio todavía no activó su tienda online.
        </p>
      </div>
    );
  }

  const perks = buildPerks(catalog.checkout);
  const activeCategory = categories.find((category) => category.id === categoryId);
  const filtering = Boolean(search.trim() || categoryId);
  // Devices have no categories: they show on "Todo" and match the search box.
  const searchTerms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visibleDevices = categoryId
    ? []
    : devices.filter((device) => {
        const haystack = `${device.title} ${device.conditionLabel}`.toLowerCase();
        return searchTerms.every((term) => haystack.includes(term));
      });
  const hideEmptyProducts = !loading && products.length === 0 && visibleDevices.length > 0;
  const apple = Boolean(catalog.showDevices);

  return (
    <div className="pb-24">
      {apple ? <AppleStoreHome slug={slug} catalog={catalog} devices={devices} hasAccessories={total > 0} /> : (
      <section className="border-b border-border px-4 pt-10 pb-8 sm:px-6 sm:pt-14 sm:pb-10">
        <p className="text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">
          Tienda online
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
          {catalog.displayName}
        </h1>
        {catalog.description ? (
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {catalog.description}
          </p>
        ) : null}

        {perks.length > 0 ? (
          <ul className="mt-6 grid grid-cols-2 gap-2 sm:mt-8 sm:gap-3 lg:grid-cols-4">
            {perks.map((perk) => (
              <li
                key={perk.title}
                className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3 sm:gap-3 sm:p-4"
              >
                <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-secondary sm:flex">
                  <perk.icon className="size-4" aria-hidden="true" />
                </span>
                <perk.icon className="mt-0.5 size-4 shrink-0 sm:hidden" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold sm:text-sm">{perk.title}</span>
                  <span className="hidden text-xs leading-relaxed text-muted-foreground sm:block">
                    {perk.detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      )}

      <div className={`sticky z-30 border-b border-border bg-background/90 backdrop-blur-md ${apple ? 'top-12' : 'top-16 sm:top-[72px]'}`}>
        <div className="flex items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar productos</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder={catalog.showDevices ? 'Buscar equipos y productos' : 'Buscar productos'}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-11 w-full rounded-full border border-border bg-card pr-4 pl-10 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus:border-foreground focus:ring-1 focus:ring-foreground"
            />
          </label>
          <label className="relative shrink-0">
            <span className="sr-only">Ordenar productos</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as ProductSort)}
              className="h-11 w-36 appearance-none rounded-full border border-border bg-card pr-9 pl-4 text-sm outline-none focus:border-foreground sm:w-48"
            >
              {(Object.keys(SORT_LABEL) as ProductSort[]).map((key) => (
                <option key={key} value={key}>
                  {SORT_LABEL[key]}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </label>
        </div>

        {categories.length > 0 ? (
          <nav
            aria-label="Categorías"
            className="flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden"
          >
            {[{ id: '', name: 'Todo' }, ...categories].map((category) => {
              const active = categoryId === category.id;
              return (
                <button
                  key={category.id || 'all'}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryId(category.id)}
                  className={`h-9 shrink-0 rounded-full border px-4 text-sm transition-colors ${
                    active
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-card text-foreground hover:border-foreground/40'
                  }`}
                >
                  {category.name}
                </button>
              );
            })}
          </nav>
        ) : null}
      </div>

      {catalog.tradeInEnabled && !apple ? (
        <section className="px-4 pt-6 sm:px-6 sm:pt-8">
          <Link
            href={`/c/${slug}/plan-canje`}
            className="flex items-center gap-4 rounded-3xl bg-foreground px-5 py-5 text-background transition-opacity hover:opacity-90 sm:px-7"
          >
            <RefreshCw className="size-8 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold">Plan canje</p>
              <p className="text-sm opacity-80">Entregá tu iPhone usado como parte de pago. Cotizalo online en 1 minuto.</p>
            </div>
            <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
          </Link>
        </section>
      ) : null}

      {apple && visibleDevices.length > 0 ? (
        <section className="px-4 pt-10 sm:px-6 sm:pt-14">
          {search.trim() ? (
            <h2 className="text-2xl font-semibold tracking-tight sm:text-[28px]">Resultados para “{search.trim()}”.</h2>
          ) : null}
          {groupByCategory(visibleDevices).map((family) => {
            const byModel = new Map<string, StorefrontDevice[]>();
            for (const device of family.devices) byModel.set(device.model, [...(byModel.get(device.model) ?? []), device]);
            return (
              <div key={family.value} id={categoryAnchor(family.value)} className="scroll-mt-32 pt-10 first:pt-0">
                <h2 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
                  {family.label}. <span className="text-muted-foreground">Elegí el tuyo.</span>
                </h2>
                {[...byModel.entries()].map(([model, items]) => (
                  <div key={model} id={modelAnchor(model)} className="scroll-mt-32 pt-8">
                    <h3 className="mb-5 text-xl font-semibold tracking-tight">{model}</h3>
                    <div className={GRID}>
                      {items.map((device) => (
                        <DeviceCard key={device.id} slug={slug} device={device} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </section>
      ) : null}

      {!apple && visibleDevices.length > 0 ? (
        <section className="px-4 pt-6 sm:px-6 sm:pt-8">
          <div className="mb-5 flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-semibold tracking-tight sm:text-xl">Equipos</h2>
            <span className="shrink-0 text-xs text-muted-foreground">
              {visibleDevices.length} {visibleDevices.length === 1 ? 'publicación' : 'publicaciones'}
            </span>
          </div>
          <div className={GRID}>
            {visibleDevices.map((device) => (
              <DeviceCard key={device.id} slug={slug} device={device} />
            ))}
          </div>
        </section>
      ) : null}

      {hideEmptyProducts ? null : (
      <section id={apple ? ACCESSORIES_ANCHOR : undefined} className="scroll-mt-32 px-4 pt-6 sm:px-6 sm:pt-8">
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <h2 className="font-display text-lg font-semibold tracking-tight sm:text-xl">
            {search.trim()
              ? `Resultados para “${search.trim()}”`
              : (activeCategory?.name ?? (apple ? 'Accesorios.' : 'Todos los productos'))}
          </h2>
          {!loading && products.length > 0 ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              {total} {total === 1 ? 'producto' : 'productos'}
            </span>
          ) : null}
        </div>

        {loading ? (
          <ProductGridSkeleton />
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-20 text-center">
            {filtering ? (
              <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
            ) : (
              <PackageX className="size-8 text-muted-foreground" aria-hidden="true" />
            )}
            <p className="text-sm text-muted-foreground">
              {filtering
                ? 'No encontramos productos para tu búsqueda.'
                : 'Todavía no hay productos publicados.'}
            </p>
            {filtering ? (
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={() => {
                  setSearch('');
                  setCategoryId('');
                }}
              >
                Ver todos los productos
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className={GRID}>
              {products.map((product, index) => (
                <ProductCard key={product.id} slug={slug} product={product} priority={index < 4} />
              ))}
            </div>
            {page < pages ? (
              <div className="flex justify-center pt-10">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 rounded-full px-8"
                  disabled={loadingMore}
                  onClick={() => void loadMore()}
                >
                  {loadingMore ? 'Cargando…' : 'Ver más productos'}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>
      )}
      <CartBar slug={slug} />
    </div>
  );
}

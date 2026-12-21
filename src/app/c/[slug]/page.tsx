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
import { ACCESSORIES_ANCHOR, AppleStoreHome, categoryAnchor, groupByCategory } from './_lib/apple-home';
import { ProductMarquee } from './_lib/product-marquee';
import { StoreHero, type HeroSlide } from './_lib/store-hero';
import { prepareHeroCutout } from './_lib/use-cutout';
import { ProductCard, ProductCardSkeleton } from './_lib/product-card';

const SORT_LABEL: Record<ProductSort, string> = {
  relevance: 'Destacados',
  price_asc: 'Menor precio',
  price_desc: 'Mayor precio',
  name: 'Nombre (A-Z)',
  newest: 'Más nuevos',
};

const GRID = 'grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-5 sm:gap-y-12 md:grid-cols-3 lg:grid-cols-4';
const APPLE_GRID = 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

/** Products well above the usual price get a double tile in the mosaic. */
function isHeadliner(product: StorefrontProduct, all: StorefrontProduct[]) {
  if (!product.imageUrl || !product.price) return false;
  const prices = all.map((item) => Number(item.price ?? 0)).filter((price) => price > 0).sort((a, b) => a - b);
  const median = prices[Math.floor(prices.length / 2)] ?? 0;
  return prices.length >= 6 && Number(product.price) >= median * 3;
}

function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className={GRID} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}

/** Photos tried per category before leaving it out of the opening. */
const HERO_CANDIDATES_PER_CATEGORY = 5;
const HERO_MAX_SLIDES = 8;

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
  // One product per category with a studio-quality photo; independent of the buyer's filters.
  const [showcase, setShowcase] = useState<HeroSlide[]>([]);
  const [marquee, setMarquee] = useState<StorefrontProduct[]>([]);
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

  useEffect(() => {
    if (!catalog || catalog.showDevices) return;
    let active = true;
    void storefrontService
      .listProducts(slug, { page: 1, sort: 'price_desc', limit: 60 })
      .then((result) => {
        if (!active) return;
        const ready = result.items.filter((product) => product.imageUrl && product.inStock);
        setMarquee(ready);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [catalog, slug]);

  useEffect(() => {
    if (!catalog || catalog.showDevices || !categories.length) return;
    let active = true;
    // Each category is represented by its priciest in-stock product whose
    // photo is sharp and on a clean white backdrop (so it cuts out well).
    void Promise.all(
      categories.map(async (category): Promise<HeroSlide | null> => {
        try {
          const result = await storefrontService.listProducts(slug, {
            categoryId: category.id,
            page: 1,
            sort: 'price_desc',
            limit: 12,
          });
          const candidates = result.items
            .filter((product) => product.imageUrl && product.inStock)
            .slice(0, HERO_CANDIDATES_PER_CATEGORY);
          for (const product of candidates) {
            const cutout = await prepareHeroCutout(product.imageUrl!);
            if (cutout) return { product, cutout };
          }
        } catch {
          // A category that fails just stays out of the opening.
        }
        return null;
      }),
    ).then((picks) => {
      if (!active) return;
      const seen = new Set<string>();
      const slides = picks.filter((slide): slide is HeroSlide => {
        if (!slide || seen.has(slide.product.id)) return false;
        seen.add(slide.product.id);
        return true;
      });
      setShowcase(slides.slice(0, HERO_MAX_SLIDES));
    });
    return () => {
      active = false;
    };
  }, [catalog, categories, slug]);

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
      <>
        <StoreHero slug={slug} catalog={catalog} slides={showcase} />
        <ProductMarquee slug={slug} products={marquee} />
      </>
      )}

      <div id={apple ? undefined : 'productos'} className={`sticky z-30 scroll-mt-20 border-b border-border bg-background/95 backdrop-blur-md ${apple ? 'top-12' : 'store-bleed top-16 sm:top-[72px]'}`}>
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6">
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
            className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden"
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
        <section className="px-4 sm:px-6">
          {groupByCategory(visibleDevices).map((family) => (
            <div key={family.value} id={categoryAnchor(family.value)} className="scroll-mt-32 pt-12">
              <h2 className="mb-6 text-3xl font-semibold tracking-tight sm:text-4xl">{family.label}</h2>
              <div className={APPLE_GRID}>
                {family.devices.map((device) => (
                  <DeviceCard key={device.id} slug={slug} device={device} />
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {!apple && visibleDevices.length > 0 ? (
        <section className="px-4 pt-6 sm:px-6 sm:pt-8">
          <div className="mb-5 flex items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold sm:text-4xl">Equipos</h2>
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
          <h2 className={`font-semibold tracking-tight ${apple ? 'pt-6 text-3xl sm:text-4xl' : 'font-display text-2xl sm:text-4xl'}`}>
            {search.trim()
              ? `Resultados para “${search.trim()}”`
              : (activeCategory?.name ?? (apple ? 'Accesorios' : 'Todos los productos'))}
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
            <div className={`${GRID} grid-flow-dense`}>
              {products.map((product, index) => (
                <ProductCard
                  key={product.id}
                  slug={slug}
                  product={product}
                  priority={index < 4}
                  large={!apple && isHeadliner(product, products)}
                />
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

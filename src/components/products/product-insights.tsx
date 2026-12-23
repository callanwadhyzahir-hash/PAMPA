'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Hourglass, PackageX, TrendingDown, Wallet, AlertTriangle } from 'lucide-react';

import { ProductImage } from '@/components/pampa-ui';
import { StatCard } from '@/components/dashboard/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatMoney, formatQuantity } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  productsService,
  type ProductInsight,
  type ProductInsightItem,
  type ProductInsights,
} from '@/services/catalog/products.service';

export const INSIGHT_LABELS: Record<ProductInsight, string> = {
  LOW_STOCK: 'Stock bajo',
  OUT_OF_STOCK: 'Sin stock',
  UNSOLD: 'Sin vender',
  BELOW_COST: 'Precio igual o menor al costo',
};

type ListKey = 'topSellers' | 'restock' | 'unsoldProducts';

/** What matters about the products, on top of the catalog. */
export function ProductInsightsPanel({
  refreshKey,
  active,
  onFilter,
  onOpen,
}: {
  /** Changes when products or stock change, to reload the figures. */
  refreshKey: number;
  active: ProductInsight | null;
  onFilter: (insight: ProductInsight | null) => void;
  onOpen: (productId: string) => void;
}) {
  const [data, setData] = useState<ProductInsights | null>(null);
  const [failed, setFailed] = useState(false);
  // Phones show one list at a time, so the catalog stays close.
  const [list, setList] = useState<ListKey>('topSellers');

  useEffect(() => {
    let current = true;
    productsService
      .insights()
      .then((result) => {
        if (!current) return;
        setData(result);
        setFailed(false);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [refreshKey]);

  if (!data) {
    return failed ? (
      <p className="text-sm text-muted-foreground">
        No se pudieron cargar las estadísticas de productos.
      </p>
    ) : (
      <div
        className="h-36 animate-pulse rounded-3xl bg-muted"
        role="status"
        aria-label="Cargando estadísticas"
      />
    );
  }
  if (data.activeProducts === 0) return null;

  const { owner, periodDays } = data;
  const lists: Array<{
    key: ListKey;
    title: string;
    hint: string;
    empty: string;
    detail: (item: ProductInsightItem) => ReactNode;
  }> = [
    {
      key: 'topSellers',
      title: 'Más vendidos',
      hint: `Últimos ${periodDays} días`,
      empty: `No hubo ventas en los últimos ${periodDays} días.`,
      detail: (item) => (
        <>
          <strong className="text-foreground">
            {formatQuantity(item.sold, item.unit)}
          </strong>
          {item.revenue !== undefined ? ` · ${formatMoney(item.revenue)}` : ''}
        </>
      ),
    },
    {
      key: 'restock',
      title: 'Para reponer',
      hint: 'Se venden y quedan pocos',
      empty: 'Lo que más se vende tiene stock.',
      detail: (item) => (
        <>
          <strong
            className={
              Number(item.stock) > 0 ? 'text-warning' : 'text-destructive'
            }
          >
            {Number(item.stock) > 0
              ? `Quedan ${formatQuantity(item.stock, item.unit)}`
              : 'Sin stock'}
          </strong>
          {` · vendiste ${formatQuantity(item.sold, item.unit)}`}
        </>
      ),
    },
    {
      key: 'unsoldProducts',
      title: 'Sin vender',
      hint: `Más de ${periodDays} días con stock`,
      empty: `Ningún producto cargado hace más de ${periodDays} días está sin venderse.`,
      detail: (item) => `${formatQuantity(item.stock, item.unit)} en stock`,
    },
  ];

  const filterCard = (
    insight: ProductInsight,
    count: number,
    card: ReactNode,
  ) => (
    <button
      type="button"
      aria-pressed={active === insight}
      disabled={count === 0 && active !== insight}
      onClick={() => onFilter(active === insight ? null : insight)}
      className={cn(
        'rounded-3xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:cursor-pointer enabled:hover:shadow-md [&>*]:h-full',
        active === insight && 'ring-2 ring-foreground',
      )}
    >
      {card}
    </button>
  );

  return (
    <section className="space-y-4" aria-label="Estadísticas de productos">
      <div
        className={cn(
          'grid grid-cols-2 gap-3 sm:gap-4',
          owner ? 'lg:grid-cols-4' : 'sm:grid-cols-3',
        )}
      >
        {filterCard(
          'LOW_STOCK',
          data.lowStock,
          <StatCard
            label="Stock bajo"
            value={String(data.lowStock)}
            detail="En su mínimo, o 3 o menos"
            icon={<AlertTriangle />}
            tone={data.lowStock > 0 ? 'warning' : 'neutral'}
          />,
        )}
        {filterCard(
          'OUT_OF_STOCK',
          data.outOfStock,
          <StatCard
            label="Sin stock"
            value={String(data.outOfStock)}
            detail="Productos activos agotados"
            icon={<PackageX />}
            tone={data.outOfStock > 0 ? 'destructive' : 'neutral'}
          />,
        )}
        {filterCard(
          'UNSOLD',
          data.unsold,
          <StatCard
            label="Sin vender"
            value={String(data.unsold)}
            detail={`Más de ${periodDays} días con stock`}
            icon={<Hourglass />}
            accent="violet"
          />,
        )}
        {owner ? (
          <div className="max-sm:[&_.font-mono]:text-base [&>*]:h-full">
          <StatCard
            label="Invertido en stock"
            value={wholeMoney(owner.invested)}
            detail={
              <>
                A precio de venta: {wholeMoney(owner.saleValue)}
                {owner.withoutCost > 0
                  ? ` · ${owner.withoutCost} sin costo cargado`
                  : ''}
              </>
            }
            icon={<Wallet />}
            accent="green"
          />
          </div>
        ) : null}
      </div>

      {owner && owner.belowCost > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-destructive/30 px-4 py-3 text-sm">
          <span className="flex items-center gap-2">
            <TrendingDown className="size-4 text-destructive" aria-hidden />
            {owner.belowCost === 1
              ? '1 producto se vende a su costo o a menos.'
              : `${owner.belowCost} productos se venden a su costo o a menos.`}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={active === 'BELOW_COST'}
            onClick={() =>
              onFilter(active === 'BELOW_COST' ? null : 'BELOW_COST')
            }
          >
            {active === 'BELOW_COST' ? 'Ver todos' : 'Revisar precios'}
          </Button>
        </div>
      ) : null}

      <div className="flex gap-1.5 lg:hidden" role="group" aria-label="Elegir lista">
        {lists.map((item) => (
          <Button
            key={item.key}
            type="button"
            size="sm"
            className="flex-1 px-2"
            variant={list === item.key ? 'lime' : 'outline'}
            aria-pressed={list === item.key}
            onClick={() => setList(item.key)}
          >
            {item.title}
          </Button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {lists.map((item) => (
          <Card
            key={item.key}
            className={cn('py-0', list !== item.key && 'max-lg:hidden')}
          >
            <CardContent className="p-5">
              <h2 className="font-semibold">{item.title}</h2>
              <p className="text-xs text-muted-foreground">{item.hint}</p>
              {data[item.key].length === 0 ? (
                <p className="py-6 text-sm text-muted-foreground">
                  {item.empty}
                </p>
              ) : (
                <ol className="-mx-2 mt-2">
                  {data[item.key].map((product) => (
                    <li key={product.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-muted"
                        onClick={() => onOpen(product.id)}
                      >
                        <ProductImage
                          src={product.imageUrl}
                          alt=""
                          size="sm"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {product.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {item.detail(product)}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}

/** Cents only add noise to figures this size. */
function wholeMoney(value: string) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(Number(value));
}

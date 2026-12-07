'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, LoaderCircle, PackagePlus } from 'lucide-react';

import { Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { useWarehouses } from '@/components/apple/hooks';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { LoadingState } from '@/components/pampa-ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import {
  ACCESSORY_CATEGORIES,
  APPLE_ACCESSORIES,
  accessoryCode,
  accessoryImage,
  type AppleAccessory,
} from '@/lib/apple-accessories';
import { cn } from '@/lib/utils';
import { productCategoriesService } from '@/services/catalog/product-categories.service';
import { productsService } from '@/services/catalog/products.service';
import { stockService } from '@/services/inventory/stock.service';

interface Row {
  selected: boolean;
  price: string;
  cost: string;
  stock: string;
}

const EMPTY_ROW: Row = { selected: false, price: '', cost: '', stock: '' };

function amount(value: string) {
  const parsed = Number(value.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

async function imageFile(accessory: AppleAccessory) {
  const response = await fetch(accessoryImage(accessory));
  if (!response.ok) throw new Error('No se pudo leer la imagen.');
  return new File([await response.blob()], `${accessory.slug}.webp`, { type: 'image/webp' });
}

/**
 * One-click starter catalog: official Apple accessories become regular
 * products (stock by quantity) with the official image, ready for the POS
 * and the online store.
 */
export default function AppleAccessoriesPage() {
  const { user } = useAuthSession();
  const canCreate = user?.permissions.includes('products.create') ?? false;
  const canAdjust = user?.permissions.includes('stock.adjust') ?? false;
  const warehouses = useWarehouses();
  const [warehouseId, setWarehouseId] = useState('');
  const [existing, setExisting] = useState<Set<string> | null>(null);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    productsService
      .list({ search: 'APL-', limit: 100 })
      .then((page) => active && setExisting(new Set(page.items.map((product) => product.code))))
      .catch(() => active && setExisting(new Set()));
    return () => {
      active = false;
    };
  }, []);

  const mainWarehouse = warehouseId || warehouses.find((w) => w.is_main)?.id || warehouses[0]?.id || '';
  const selected = useMemo(
    () => APPLE_ACCESSORIES.filter((accessory) => rows[accessory.slug]?.selected && !existing?.has(accessoryCode(accessory))),
    [rows, existing],
  );
  const missingPrice = selected.filter((accessory) => amount(rows[accessory.slug].price) <= 0);

  const row = (slug: string) => rows[slug] ?? EMPTY_ROW;
  const setRow = (slug: string, patch: Partial<Row>) =>
    setRows((current) => ({ ...current, [slug]: { ...(current[slug] ?? EMPTY_ROW), ...patch } }));

  function toggleCategory(category: string, value: boolean) {
    setRows((current) => {
      const next = { ...current };
      for (const accessory of APPLE_ACCESSORIES) {
        if (accessory.category !== category || existing?.has(accessoryCode(accessory))) continue;
        next[accessory.slug] = { ...(next[accessory.slug] ?? EMPTY_ROW), selected: value };
      }
      return next;
    });
  }

  async function handleCreate() {
    if (!selected.length) return;
    if (missingPrice.length) {
      setError(`Poné el precio de venta de: ${missingPrice.map((a) => a.name).join(', ')}.`);
      return;
    }
    setRunning(true);
    setError(null);
    setNotice(null);
    const done: string[] = [];
    const failed: string[] = [];
    try {
      // Reuse categories with the same name; create the missing ones.
      const categories = await productCategoriesService.list();
      const categoryId = new Map(categories.map((category) => [category.name.toLowerCase(), category.id]));
      for (const name of new Set(selected.map((accessory) => accessory.category))) {
        if (!categoryId.has(name.toLowerCase())) {
          const created = await productCategoriesService.create({ name, description: 'Accesorios originales Apple.' });
          categoryId.set(name.toLowerCase(), created.id);
        }
      }

      for (const [index, accessory] of selected.entries()) {
        setProgress(`Cargando ${index + 1} de ${selected.length}: ${accessory.name}`);
        const values = row(accessory.slug);
        try {
          const product = await productsService.create({
            code: accessoryCode(accessory),
            name: accessory.name,
            description: accessory.description,
            categoryId: categoryId.get(accessory.category.toLowerCase()),
            cost: amount(values.cost),
            salePrice: amount(values.price),
            catalogVisible: true,
          });
          await productsService.uploadImage(product.id, await imageFile(accessory)).catch(() => undefined);
          const quantity = Math.floor(amount(values.stock));
          if (quantity > 0 && mainWarehouse && canAdjust) {
            await stockService.adjust({
              productId: product.id,
              warehouseId: mainWarehouse,
              movementType: 'INITIAL',
              quantity,
              reason: 'Stock inicial de accesorios Apple',
            });
          }
          done.push(accessoryCode(accessory));
        } catch (reason) {
          failed.push(`${accessory.name} (${errorMessage(reason)})`);
        }
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setExisting((current) => new Set([...(current ?? []), ...done]));
      setRows((current) => {
        const next = { ...current };
        for (const accessory of selected) delete next[accessory.slug];
        return next;
      });
      setProgress(null);
      setRunning(false);
      if (done.length) setNotice(`Se cargaron ${done.length} accesorios con su imagen. Ya están en Productos y en tu tienda online.`);
      if (failed.length) setError(`No se pudieron cargar: ${failed.join('; ')}`);
    }
  }

  if (!existing) return <LoadingState label="Cargando accesorios" />;

  return (
    <PageContainer className="space-y-6 pb-28">
      <SectionTitle
        size="page"
        eyebrow="Apple / Accesorios"
        title="Accesorios Apple"
        description="Elegí los accesorios originales que vendés, poné precio y stock: se crean como productos con su foto oficial, listos para vender y para tu tienda online."
      />

      {!canCreate ? <Notice>Tu usuario no tiene permiso para crear productos.</Notice> : null}
      {notice ? (
        <Notice tone="success">
          {notice} <Link href="/dashboard/products" className="underline">Ver productos</Link>
        </Notice>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}

      {canAdjust && warehouses.length > 1 ? (
        <label className="flex items-center gap-3 text-sm">
          <span className="text-muted-foreground">El stock inicial entra en</span>
          <select className={`${selectClass} w-56`} value={mainWarehouse} onChange={(e) => setWarehouseId(e.target.value)}>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {ACCESSORY_CATEGORIES.map((category) => {
        const items = APPLE_ACCESSORIES.filter((accessory) => accessory.category === category);
        const pending = items.filter((accessory) => !existing.has(accessoryCode(accessory)));
        const allSelected = pending.length > 0 && pending.every((accessory) => row(accessory.slug).selected);
        return (
          <section key={category} className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{category}</h2>
              {pending.length ? (
                <button type="button" className="text-sm text-primary hover:underline" onClick={() => toggleCategory(category, !allSelected)}>
                  {allSelected ? 'Quitar todos' : 'Elegir todos'}
                </button>
              ) : null}
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {items.map((accessory) => {
                const added = existing.has(accessoryCode(accessory));
                const values = row(accessory.slug);
                return (
                  <div
                    key={accessory.slug}
                    className={cn(
                      'flex gap-3 rounded-sm border bg-card p-3 transition-colors',
                      values.selected ? 'border-primary' : 'border-border',
                      added && 'opacity-60',
                    )}
                  >
                    <button
                      type="button"
                      disabled={added || !canCreate}
                      onClick={() => setRow(accessory.slug, { selected: !values.selected })}
                      className="relative flex size-20 shrink-0 items-center justify-center rounded-sm bg-white p-1"
                      aria-pressed={values.selected}
                      aria-label={`Elegir ${accessory.name}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={accessoryImage(accessory)} alt="" className="size-full object-contain" loading="lazy" />
                      {values.selected || added ? (
                        <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="size-3" />
                        </span>
                      ) : null}
                    </button>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div>
                        <p className="text-sm leading-snug font-medium">{accessory.name}</p>
                        <p className="text-xs text-muted-foreground">{added ? 'Ya está en tus productos.' : accessory.description}</p>
                      </div>
                      {values.selected && !added ? (
                        <div className="grid grid-cols-3 gap-2">
                          <Input aria-label="Precio de venta" inputMode="decimal" placeholder="Precio $" value={values.price} onChange={(e) => setRow(accessory.slug, { price: e.target.value })} className="h-8 text-xs" />
                          <Input aria-label="Costo" inputMode="decimal" placeholder="Costo $" value={values.cost} onChange={(e) => setRow(accessory.slug, { cost: e.target.value })} className="h-8 text-xs" />
                          {canAdjust ? (
                            <Input aria-label="Stock inicial" inputMode="numeric" placeholder="Stock" value={values.stock} onChange={(e) => setRow(accessory.slug, { stock: e.target.value })} className="h-8 text-xs" />
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
          <span className="text-sm text-muted-foreground">
            {progress ?? (selected.length ? `${selected.length} elegidos` : 'Elegí los accesorios que vendés')}
          </span>
          <Button onClick={() => void handleCreate()} disabled={running || !selected.length || !canCreate}>
            {running ? <LoaderCircle className="size-4 animate-spin" /> : <PackagePlus className="size-4" />}
            Cargar {selected.length || ''} accesorios
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}

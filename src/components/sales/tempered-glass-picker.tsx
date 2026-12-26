'use client';

import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';

import { ProductResult } from '@/components/sales/product-result';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { DraftItem } from '@/lib/sales/draft-items';
import {
  productsService,
  type Product,
} from '@/services/catalog/products.service';

const PRICE_KEY = 'pampa.pos.temperedGlassPrice';

/**
 * Tempered glass at the counter: glasses loaded in the catalog are listed,
 * and any other one is charged by typing the phone model and the price.
 */
export function TemperedGlassPicker({
  warehouseId,
  items,
  formatPrice,
  onAddProduct,
  onAddCustom,
  refreshKey,
}: {
  warehouseId: string;
  items: DraftItem[];
  formatPrice: (value: string) => string;
  onAddProduct: (product: Product, variantId?: string) => void;
  onAddCustom: (name: string, unitPrice: string) => void;
  refreshKey: number;
}) {
  const [model, setModel] = useState('');
  // Mounted only after a click, so the browser storage is available. The last
  // price is kept because most glasses cost the same.
  const [price, setPrice] = useState(
    () => window.localStorage.getItem(PRICE_KEY) ?? '',
  );
  const [models, setModels] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const phone = model.trim().replace(/\s+/g, ' ');

  useEffect(() => {
    let active = true;
    productsService
      .caseModels()
      .then((brands) => {
        if (!active) return;
        setModels(
          brands
            .filter((group) => group.brand !== 'Otras')
            .flatMap((group) => group.models.map((item) => item.model)),
        );
      })
      // Only suggestions: any model can be typed.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      productsService
        .list({ search: `templado ${phone}`.trim(), isActive: true, limit: 20 })
        .then((page) => active && setLoaded(page.items))
        // Charging by hand works without the list.
        .catch(() => active && setLoaded([]));
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [phone, refreshKey]);

  function add() {
    if (!phone) return setError('Escribí el modelo del celular.');
    if (!(Number(price) > 0)) return setError('Poné el precio del vidrio.');
    window.localStorage.setItem(PRICE_KEY, price);
    onAddCustom(`Vidrio templado ${phone}`, price);
    setModel('');
    setError(null);
  }

  // Inside the sale form, Enter must add the glass and not charge the sale.
  function addOnEnter(event: React.KeyboardEvent) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    add();
  }

  return (
    <div className="space-y-3 rounded-xl border bg-muted/40 p-3">
      <div className="grid items-end gap-2 sm:grid-cols-[1fr_140px_auto]">
        <label className="space-y-1.5 text-sm font-medium">
          <span>Modelo del celular</span>
          <Input
            autoFocus
            list="tempered-glass-models"
            maxLength={150}
            placeholder="Ej.: iPhone 15 Pro"
            value={model}
            onChange={(event) => {
              setModel(event.target.value);
              setError(null);
            }}
            onKeyDown={addOnEnter}
          />
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          <span>Precio</span>
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={price}
            onChange={(event) => {
              setPrice(event.target.value);
              setError(null);
            }}
            onKeyDown={addOnEnter}
          />
        </label>
        <Button type="button" onClick={add}>
          <Plus className="size-4" aria-hidden />
          Agregar vidrio
        </Button>
      </div>
      <datalist id="tempered-glass-models">
        {models.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loaded.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">Vidrios ya cargados</p>
          <div className="max-h-60 overflow-y-auto rounded-lg border bg-card">
            {loaded.map((product) => (
              <ProductResult
                key={product.id}
                product={product}
                warehouseId={warehouseId}
                items={items}
                price={formatPrice(product.sale_price)}
                onAdd={(variantId) => onAddProduct(product, variantId)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

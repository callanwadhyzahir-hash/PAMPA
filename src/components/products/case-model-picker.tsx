'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

import {
  productsService,
  type CaseBrand,
  type CaseFilter,
} from '@/services/catalog/products.service';

/**
 * Brand → model chips to locate phone cases. Renders nothing for shops
 * without cases.
 */
export function CaseModelPicker({
  value,
  onChange,
  refreshKey = 0,
}: {
  value: CaseFilter | null;
  onChange: (value: CaseFilter | null) => void;
  /** Bump it when products or stock change to reload the counts. */
  refreshKey?: number;
}) {
  const [brands, setBrands] = useState<CaseBrand[]>([]);

  useEffect(() => {
    let active = true;
    productsService
      .caseModels()
      .then((rows) => active && setBrands(rows))
      // An optional shortcut: the search still works without it.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (brands.length === 0) return null;
  const selected = brands.find((group) => group.brand === value?.brand);

  return (
    <div className="space-y-2">
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Marca de la funda"
      >
        <span className="mr-1 text-sm font-medium">Fundas</span>
        {brands.map((group) => (
          <Chip
            key={group.brand}
            selected={group.brand === value?.brand}
            onClick={() =>
              onChange(
                group.brand === value?.brand ? null : { brand: group.brand },
              )
            }
            label={group.brand}
            units={group.units}
          />
        ))}
        {value ? (
          <button
            type="button"
            className="inline-flex min-h-9 items-center gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => onChange(null)}
          >
            <X className="size-3.5" aria-hidden />
            Quitar filtro
          </button>
        ) : null}
      </div>
      {selected ? (
        <div
          className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-xl border bg-muted/40 p-2"
          role="group"
          aria-label={`Modelos de ${selected.brand}`}
        >
          {selected.models.map((item) => (
            <Chip
              key={item.model}
              selected={item.model === value?.model}
              onClick={() =>
                onChange(
                  item.model === value?.model
                    ? { brand: selected.brand }
                    : { brand: selected.brand, model: item.model },
                )
              }
              label={shortModel(selected.brand, item.model)}
              units={item.units}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Chip({
  label,
  units,
  selected,
  onClick,
}: {
  label: string;
  units: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      title={`${units} en stock`}
      onClick={onClick}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${
        selected
          ? 'border-primary bg-primary text-primary-foreground'
          : 'bg-card hover:bg-muted'
      }`}
    >
      {label}
      <span className="text-xs tabular-nums opacity-70">{units}</span>
    </button>
  );
}

/** "iPhone 16 Pro" → "16 Pro": the brand is already selected above. */
function shortModel(brand: string, model: string) {
  return model.startsWith(`${brand} `) ? model.slice(brand.length + 1) : model;
}

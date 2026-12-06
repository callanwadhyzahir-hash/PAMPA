'use client';

import { useMemo, useState } from 'react';
import { LoaderCircle } from 'lucide-react';

import { Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { isValidImei } from '@/lib/apple';
import { devicesService, type DeviceCondition, type DeviceGrade, type DeviceInput } from '@/services/apple/apple.service';
import type { Warehouse } from '@/services/inventory/warehouses.service';

const COLUMNS = ['IMEI o serie', 'Modelo', 'Capacidad', 'Color', 'Condición', 'Batería %', 'Costo USD', 'Precio USD', 'Mayorista USD', 'Grado'];

const CONDITIONS: Record<string, DeviceCondition> = {
  nuevo: 'NEW_SEALED', sellado: 'NEW_SEALED', 'nuevo sellado': 'NEW_SEALED', new: 'NEW_SEALED',
  abierto: 'NEW_OPEN', 'nuevo abierto': 'NEW_OPEN', 'caja abierta': 'NEW_OPEN',
  usado: 'USED', used: 'USED', seminuevo: 'USED',
  reacondicionado: 'REFURBISHED', refurbished: 'REFURBISHED', refurb: 'REFURBISHED',
};

interface ParsedRow {
  line: number;
  input?: DeviceInput;
  error?: string;
}

function number(value: string | undefined): number | undefined {
  if (!value?.trim()) return undefined;
  const normalized = value.replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parse(text: string, warehouseId: string): ParsedRow[] {
  return text
    .split(/\r?\n/)
    .map((line, index) => ({ cells: line.split(/\t|;/).map((cell) => cell.trim()), line: index + 1 }))
    .filter(({ cells }) => cells.some(Boolean))
    .filter(({ cells }) => !/imei|modelo/i.test(cells[0] ?? '') || /\d{6,}/.test(cells[0]))
    .map(({ cells, line }) => {
      const [identity = '', model = '', capacity, color, condition, battery, cost, price, wholesale, grade] = cells;
      const digits = identity.replace(/\D/g, '');
      const isImei = digits.length >= 14 && digits.length === identity.replace(/[\s-]/g, '').length;
      if (!identity) return { line, error: 'Falta IMEI o número de serie.' };
      if (isImei && !isValidImei(digits)) return { line, error: `IMEI inválido (${identity}).` };
      if (model.length < 2) return { line, error: 'Falta el modelo.' };
      const conditionKey = condition?.toLowerCase().trim() ?? '';
      const parsedCondition = conditionKey ? CONDITIONS[conditionKey] : 'NEW_SEALED';
      if (!parsedCondition) return { line, error: `Condición desconocida: "${condition}".` };
      const costUsd = number(cost) ?? 0;
      const priceUsd = number(price) ?? 0;
      const gradeValue = grade?.toUpperCase().trim();
      return {
        line,
        input: {
          imei: isImei ? digits : undefined,
          serialNumber: isImei ? undefined : identity.toUpperCase(),
          model,
          capacity: capacity || undefined,
          color: color || undefined,
          condition: parsedCondition,
          batteryHealth: number(battery),
          costUsd,
          priceUsd,
          wholesalePriceUsd: number(wholesale),
          grade: gradeValue && ['A+', 'A', 'B', 'C'].includes(gradeValue) ? (gradeValue as DeviceGrade) : undefined,
          warehouseId: warehouseId || undefined,
        },
      };
    });
}

export function DeviceImportDialog({
  open,
  onOpenChange,
  warehouses,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: Warehouse[];
  onImported: (created: number) => void;
}) {
  const [text, setText] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = useMemo(() => parse(text, warehouseId), [text, warehouseId]);
  const valid = rows.filter((row) => row.input);
  const invalid = rows.filter((row) => row.error);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const result = await devicesService.bulkCreate(valid.map((row) => row.input!));
      onImported(result.created);
      setText('');
      onOpenChange(false);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Importar equipos desde Excel</DialogTitle>
          <DialogDescription>
            Copiá las filas de tu planilla y pegalas acá. Columnas en este orden: {COLUMNS.join(' · ')}. Las últimas son opcionales.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <select className={selectClass} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} aria-label="Depósito">
            <option value="">Depósito: sin asignar</option>
            {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>Depósito: {warehouse.name}</option>)}
          </select>
          <Textarea
            rows={9}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="font-mono text-xs"
            placeholder={'356789012345678\tiPhone 15 Pro\t256 GB\tTitanio natural\tNuevo\t100\t950\t1150\t1080\n353456789012340\tiPhone 13\t128 GB\tMedianoche\tUsado\t86\t380\t520\t\tA'}
          />
          {rows.length ? (
            <div className="rounded-sm border border-border">
              <div className="flex items-center justify-between border-b border-border px-3 py-2 text-sm">
                <span><strong>{valid.length}</strong> listos para importar</span>
                {invalid.length ? <span className="text-destructive">{invalid.length} con errores</span> : null}
              </div>
              <ul className="max-h-48 divide-y divide-border overflow-y-auto text-xs">
                {rows.slice(0, 200).map((row) => (
                  <li key={row.line} className="flex gap-3 px-3 py-1.5">
                    <span className="w-10 shrink-0 text-muted-foreground">#{row.line}</span>
                    {row.input ? (
                      <span className="truncate">
                        {row.input.model} {row.input.capacity ?? ''} {row.input.color ?? ''} · <span className="font-mono">{row.input.imei ?? row.input.serialNumber}</span> · USD {row.input.priceUsd}
                      </span>
                    ) : (
                      <span className="text-destructive">{row.error}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {error ? <Notice>{error}</Notice> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button variant="lime" disabled={saving || !valid.length || invalid.length > 0} onClick={() => void submit()}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : null}
            Importar {valid.length || ''} equipos
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

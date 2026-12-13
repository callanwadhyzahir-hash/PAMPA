'use client';

import { useState, type FormEvent } from 'react';
import { Download, LoaderCircle } from 'lucide-react';

import { Field, Notice, errorMessage } from '@/components/apple/fields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { CONDITION_LABELS, DEVICE_STATUS_LABELS, ORIGIN_LABELS, formatDate } from '@/lib/apple';
import { devicesService, type IntakeRegisterRow } from '@/services/apple/apple.service';

function today(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(date);
}

function csvCell(value: unknown) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",;\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows: IntakeRegisterRow[]) {
  const header = ['Fecha de ingreso', 'IMEI', 'Número de serie', 'Modelo', 'Capacidad', 'Color', 'Condición', 'Origen', 'Proveedor', 'Verificación antirrobo', 'Estado actual', 'Fecha de venta'];
  const lines = rows.map((row) => [
    formatDate(row.created_at, true),
    row.imei ? `'${row.imei}` : '',
    row.serial_number,
    row.model,
    row.capacity,
    row.color,
    CONDITION_LABELS[row.condition] ?? row.condition,
    ORIGIN_LABELS[row.origin] ?? row.origin,
    row.supplier,
    row.imei_check ?? 'Sin verificación registrada',
    DEVICE_STATUS_LABELS[row.status] ?? row.status,
    row.sold_at ? formatDate(row.sold_at) : '',
  ]);
  return [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n');
}

/** Exports the intake register of used phones (CABA Ley 6.009) as CSV for Excel. */
export function IntakeRegisterDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [from, setFrom] = useState(() => today(-30));
  const [to, setTo] = useState(() => today());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const rows = await devicesService.intakeRegister({ from, to });
      if (!rows.length) {
        setError('No hay equipos ingresados en ese período.');
        return;
      }
      const url = URL.createObjectURL(new Blob([`﻿${toCsv(rows)}`], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `pampa-libro-registro-equipos-${from}-${to}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      onOpenChange(false);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={download} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Libro de registro de equipos</DialogTitle>
            <DialogDescription>
              Todos los equipos que ingresaron al stock en el período, con IMEI, origen, quién lo entregó y la verificación antirrobo. Sirve para la Ley 6.009 de CABA. Se abre con Excel.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Desde">
              <Input type="date" required value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="Hasta">
              <Input type="date" required value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
          {error ? <Notice>{error}</Notice> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" variant="lime" disabled={loading}>
              {loading ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} Descargar CSV
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

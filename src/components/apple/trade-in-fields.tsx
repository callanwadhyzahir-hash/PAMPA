'use client';

import { Field, selectClass } from '@/components/apple/fields';
import { EMPTY_IMEI_CHECK, ImeiCheckPanel, imeiCheckError, toImeiCheckInput, type ImeiCheckState } from '@/components/apple/imei-check-panel';
import { Input } from '@/components/ui/input';
import { APPLE_CAPACITIES, APPLE_MODELS, isValidImei } from '@/lib/apple';
import type { TradeInDeviceInput } from '@/services/commercial/sales.service';

export interface TradeInState {
  imei: string;
  model: string;
  capacity: string;
  color: string;
  grade: string;
  batteryHealth: string;
  amount: string;
  priceUsd: string;
  needsRepair: boolean;
  notes: string;
  check: ImeiCheckState;
}

export const EMPTY_TRADE_IN: TradeInState = {
  imei: '',
  model: '',
  capacity: '',
  color: '',
  grade: 'A',
  batteryHealth: '',
  amount: '',
  priceUsd: '',
  needsRepair: false,
  notes: '',
  check: EMPTY_IMEI_CHECK,
};

export function tradeInError(state: TradeInState): string | null {
  const digits = state.imei.replace(/\D/g, '');
  if (!digits) return 'Ingresá el IMEI del equipo que recibís.';
  if (!isValidImei(digits)) return 'El IMEI del equipo en canje no es válido.';
  if (state.model.trim().length < 2) return 'Indicá el modelo del equipo en canje.';
  if (!(Number(state.amount) > 0)) return 'Indicá cuánto le tomás el equipo.';
  return imeiCheckError(state.check, true);
}

export function toTradeInInput(state: TradeInState): TradeInDeviceInput {
  return {
    imei: state.imei.replace(/\D/g, ''),
    model: state.model.trim(),
    capacity: state.capacity || undefined,
    color: state.color.trim() || undefined,
    condition: 'USED',
    grade: (state.grade || undefined) as TradeInDeviceInput['grade'],
    batteryHealth: state.batteryHealth ? Number(state.batteryHealth) : undefined,
    priceUsd: state.priceUsd ? Number(state.priceUsd) : undefined,
    needsRepair: state.needsRepair,
    notes: state.notes.trim() || undefined,
    imeiCheck: toImeiCheckInput(state.check),
  };
}

export function TradeInFields({
  value,
  onChange,
  rate,
}: {
  value: TradeInState;
  onChange: (value: TradeInState) => void;
  rate: number | null;
}) {
  const set = <K extends keyof TradeInState>(key: K, next: TradeInState[K]) => onChange({ ...value, [key]: next });
  const digits = value.imei.replace(/\D/g, '');
  const amountUsd = rate && Number(value.amount) ? Number(value.amount) / rate : null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <datalist id="trade-in-models">{APPLE_MODELS.map((model) => <option key={model} value={model} />)}</datalist>
      <Field label="IMEI del equipo que recibís" error={digits.length === 15 && !isValidImei(digits) ? 'IMEI inválido' : null}>
        <Input inputMode="numeric" className="font-mono" value={value.imei} onChange={(e) => set('imei', e.target.value)} />
      </Field>
      <Field label="Modelo">
        <Input list="trade-in-models" value={value.model} onChange={(e) => set('model', e.target.value)} placeholder="iPhone 13" />
      </Field>
      <Field label="Capacidad">
        <select className={selectClass} value={value.capacity} onChange={(e) => set('capacity', e.target.value)}>
          <option value="">—</option>
          {APPLE_CAPACITIES.map((capacity) => <option key={capacity}>{capacity}</option>)}
        </select>
      </Field>
      <Field label="Color">
        <Input value={value.color} onChange={(e) => set('color', e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Grado">
          <select className={selectClass} value={value.grade} onChange={(e) => set('grade', e.target.value)}>
            {['A+', 'A', 'B', 'C'].map((grade) => <option key={grade}>{grade}</option>)}
          </select>
        </Field>
        <Field label="Batería %">
          <Input type="number" min={0} max={100} value={value.batteryHealth} onChange={(e) => set('batteryHealth', e.target.value)} />
        </Field>
      </div>
      <Field label="Se lo tomás en (ARS)" hint={amountUsd ? `≈ USD ${amountUsd.toFixed(0)} de costo` : 'Se descuenta del total a pagar.'}>
        <Input type="number" min={1} step="0.01" value={value.amount} onChange={(e) => set('amount', e.target.value)} />
      </Field>
      <Field label="Precio de reventa USD (opcional)">
        <Input type="number" min={0} step="0.01" value={value.priceUsd} onChange={(e) => set('priceUsd', e.target.value)} />
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" checked={value.needsRepair} onChange={(e) => set('needsRepair', e.target.checked)} />
        Necesita reparación antes de revender
      </label>
      <Field label="Observaciones" className="sm:col-span-2">
        <Input value={value.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Marcas, faltantes, caja…" />
      </Field>
      <div className="sm:col-span-2">
        <ImeiCheckPanel imei={digits} model={value.model} value={value.check} onChange={(check) => set('check', check)} required />
      </div>
    </div>
  );
}

'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ExternalLink, ShieldAlert, ShieldCheck } from 'lucide-react';

import { Field } from '@/components/apple/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isValidImei } from '@/lib/apple';
import { cn } from '@/lib/utils';
import { devicesService, type EnacomResult, type ImeiCheckInput, type TacHint } from '@/services/apple/apple.service';

/** ENACOM's public registry of phones reported stolen or lost. It has no API. */
export const ENACOM_IMEI_URL = 'https://imei.enacom.gob.ar';

export interface ImeiCheckState {
  enacom: EnacomResult | '';
  /** OFF = Buscar mi iPhone / Google account removed, ON = still linked. */
  accountLock: 'OFF' | 'ON' | '';
  sellerName: string;
  sellerDocument: string;
}

export const EMPTY_IMEI_CHECK: ImeiCheckState = { enacom: '', accountLock: '', sellerName: '', sellerDocument: '' };

export function isAppleModel(model: string): boolean {
  return /iphone|ipad|apple|watch|airpods|mac/i.test(model);
}

/** Blocking problem, or null when the unit can enter stock. */
export function imeiCheckError(state: ImeiCheckState, required: boolean): string | null {
  if (state.enacom === 'BLOCKED') return 'El IMEI figura bloqueado en ENACOM: no se puede ingresar al stock.';
  if (state.accountLock === 'ON') return 'El equipo sigue vinculado a la cuenta de su dueño: pedí que la desvincule antes de recibirlo.';
  if (!required) return null;
  if (!state.enacom) return 'Indicá el resultado de la consulta en ENACOM (o “No pude verificar”).';
  if (!state.accountLock) return 'Confirmá si el equipo está desvinculado de la cuenta de su dueño.';
  return null;
}

export function toImeiCheckInput(state: ImeiCheckState): ImeiCheckInput | undefined {
  if (!state.enacom) return undefined;
  return {
    enacom: state.enacom,
    accountLockOff: state.accountLock === '' ? undefined : state.accountLock === 'OFF',
    sellerName: state.sellerName.trim() || undefined,
    sellerDocument: state.sellerDocument.trim() || undefined,
  };
}

/** Model this company already loaded with the same TAC (first 8 IMEI digits). */
export function useTacHint(imei: string) {
  const digits = imei.replace(/\D/g, '');
  const tac = isValidImei(digits) ? digits.slice(0, 8) : '';
  const [hint, setHint] = useState<TacHint | null>(null);
  useEffect(() => {
    if (!tac) return;
    let active = true;
    devicesService
      .tacHint(tac)
      .then((result) => active && setHint(result))
      .catch(() => active && setHint(null));
    return () => {
      active = false;
    };
  }, [tac]);
  return tac && hint?.tac === tac ? hint : null;
}

function Choice<T extends string>({
  value,
  current,
  onSelect,
  tone,
  children,
}: {
  value: T;
  current: string;
  onSelect: (value: T) => void;
  tone: 'ok' | 'bad' | 'neutral';
  children: ReactNode;
}) {
  const active = value === current;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onSelect(value)}
      className={cn(
        'rounded-full border px-3 py-1.5 text-sm transition-colors',
        !active && 'border-border hover:border-foreground/40',
        active && tone === 'ok' && 'border-success bg-success-bg text-success',
        active && tone === 'bad' && 'border-destructive bg-destructive-bg text-destructive',
        active && tone === 'neutral' && 'border-foreground bg-muted',
      )}
    >
      {children}
    </button>
  );
}

/**
 * Theft check before a used phone enters stock: ENACOM registry (opened with
 * the IMEI copied), owner account unlinked, and who hands it over.
 */
export function ImeiCheckPanel({
  imei,
  model,
  value,
  onChange,
  required,
  showSeller = true,
}: {
  imei: string;
  model: string;
  value: ImeiCheckState;
  onChange: (value: ImeiCheckState) => void;
  required: boolean;
  showSeller?: boolean;
}) {
  const digits = imei.replace(/\D/g, '');
  const valid = isValidImei(digits);
  const hint = useTacHint(digits);
  const [copied, setCopied] = useState(false);
  const apple = isAppleModel(model || hint?.model || '');
  const set = <K extends keyof ImeiCheckState>(key: K, next: ImeiCheckState[K]) => onChange({ ...value, [key]: next });
  const modelMismatch =
    hint?.model && model.trim().length >= 3 && !hint.model.toLowerCase().includes(model.trim().toLowerCase()) && !model.trim().toLowerCase().includes(hint.model.toLowerCase());

  async function openEnacom() {
    try {
      await navigator.clipboard.writeText(digits);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    window.open(ENACOM_IMEI_URL, '_blank', 'noopener,noreferrer');
  }

  const blocked = value.enacom === 'BLOCKED' || value.accountLock === 'ON';
  const clean = value.enacom === 'CLEAN' && value.accountLock === 'OFF';

  return (
    <div className={cn('space-y-3 rounded-sm border p-4', blocked ? 'border-destructive/50' : clean ? 'border-success/50' : 'border-border')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {blocked ? <ShieldAlert className="size-4 text-destructive" /> : <ShieldCheck className={cn('size-4', clean && 'text-success')} />}
            Verificación antirrobo{required ? '' : ' (opcional)'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Gratis, en la base oficial de ENACOM. Queda registrada en la ficha del equipo.</p>
        </div>
        <Button type="button" size="sm" variant="outline" disabled={!valid} onClick={openEnacom}>
          <ExternalLink className="size-4" /> Consultar en ENACOM
        </Button>
      </div>

      {!valid ? (
        <p className="text-xs text-muted-foreground">Cargá un IMEI válido para verificarlo.</p>
      ) : (
        <>
          {copied ? <p className="text-xs text-muted-foreground">IMEI copiado: pegalo en la página de ENACOM.</p> : null}
          {hint?.model ? (
            <p className={cn('text-xs', modelMismatch ? 'text-destructive' : 'text-muted-foreground')}>
              Por sus primeros 8 dígitos ({hint.tac}), en tu negocio este IMEI corresponde a <strong>{hint.model}</strong>
              {modelMismatch ? '. No coincide con el modelo cargado: revisalo.' : '.'}
            </p>
          ) : null}

          <div className="space-y-1.5">
            <p className="text-sm">¿Qué dice ENACOM?</p>
            <div className="flex flex-wrap gap-2">
              <Choice value="CLEAN" current={value.enacom} onSelect={(next) => set('enacom', next)} tone="ok">Habilitado</Choice>
              <Choice value="BLOCKED" current={value.enacom} onSelect={(next) => set('enacom', next)} tone="bad">Bloqueado / reportado</Choice>
              <Choice value="NOT_CHECKED" current={value.enacom} onSelect={(next) => set('enacom', next)} tone="neutral">No pude verificar</Choice>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm">
              {apple ? '¿“Buscar mi iPhone” está desactivado?' : '¿Se eliminó la cuenta de Google del equipo?'}
              <span className="block text-xs text-muted-foreground">
                {apple ? 'Ajustes → [nombre] → Buscar mi. Si está activado, el equipo queda bloqueado a la cuenta del dueño.' : 'Ajustes → Cuentas. Si queda una cuenta, después del reseteo el equipo pide esa cuenta (FRP).'}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Choice value="OFF" current={value.accountLock} onSelect={(next) => set('accountLock', next)} tone="ok">Sí, desvinculado</Choice>
              <Choice value="ON" current={value.accountLock} onSelect={(next) => set('accountLock', next)} tone="bad">No, sigue vinculado</Choice>
            </div>
          </div>

          {showSeller ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Quién lo entrega">
                <Input value={value.sellerName} onChange={(e) => set('sellerName', e.target.value)} placeholder="Nombre y apellido" />
              </Field>
              <Field label="DNI / CUIT">
                <Input inputMode="numeric" value={value.sellerDocument} onChange={(e) => set('sellerDocument', e.target.value)} />
              </Field>
            </div>
          ) : null}

          {value.enacom === 'BLOCKED' ? (
            <p className="text-sm text-destructive">Este equipo tiene denuncia de robo, hurto o pérdida. No lo recibas ni lo repares (en CABA, la Ley 6.009 lo prohíbe expresamente).</p>
          ) : null}
        </>
      )}
    </div>
  );
}

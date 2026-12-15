'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, LoaderCircle, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';

import { Notice, errorMessage } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDate, isValidImei } from '@/lib/apple';
import { imeiChecksService, type ImeiCheck, type ImeiCheckStatus, type ImeiQuota } from '@/services/apple/apple.service';

const ENACOM_URL = 'https://www.enacom.gob.ar/imei';
/** PAMPA sales WhatsApp: packs are paid there and then enabled from Platform Admin. */
const PACK_REQUEST_URL = `https://wa.me/5493834828143?text=${encodeURIComponent('Hola, quiero contratar un pack de verificaciones de IMEI para mi negocio.')}`;

const STATUS_UI: Record<ImeiCheckStatus, { label: string; detail: string; variant: 'success' | 'danger' | 'warning' | 'default'; box: string }> = {
  CLEAN: {
    label: 'Sin denuncia',
    detail: 'No figura en la lista negra. Igual pedí factura o caja y revisá que el IMEI de *#06# coincida con el de la bandeja.',
    variant: 'success',
    box: 'bg-success-bg text-success',
  },
  BLACKLISTED: {
    label: 'Reportado como robado o extraviado',
    detail: 'No lo tomes ni lo compres: el equipo está en la lista negra y no va a funcionar con ninguna línea.',
    variant: 'danger',
    box: 'bg-destructive-bg text-destructive',
  },
  UNKNOWN: {
    label: 'Resultado no concluyente',
    detail: 'El proveedor no informó el estado de lista negra. Verificalo en ENACOM antes de seguir.',
    variant: 'warning',
    box: 'bg-warning-bg text-warning',
  },
  FAILED: {
    label: 'La verificación falló',
    detail: 'El proveedor no pudo completar la consulta. Verificalo en ENACOM.',
    variant: 'warning',
    box: 'bg-warning-bg text-warning',
  },
};

function StatusIcon({ status }: { status: ImeiCheckStatus }) {
  if (status === 'CLEAN') return <ShieldCheck className="size-7 shrink-0" />;
  if (status === 'BLACKLISTED') return <ShieldAlert className="size-7 shrink-0" />;
  return <ShieldQuestion className="size-7 shrink-0" />;
}

export default function ImeiCheckPage() {
  const [imei, setImei] = useState('');
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [findMyAvailable, setFindMyAvailable] = useState(false);
  const [isApple, setIsApple] = useState(true);
  const [quota, setQuota] = useState<ImeiQuota | null>(null);
  const [result, setResult] = useState<ImeiCheck | null>(null);
  const [history, setHistory] = useState<ImeiCheck[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const digits = imei.replace(/\D/g, '');
  const valid = isValidImei(digits);

  function loadSettings() {
    return imeiChecksService
      .settings()
      .then((s) => {
        setConfigured(s.configured);
        setFindMyAvailable(s.findMy);
        setQuota(s.quota);
      })
      .catch(() => setConfigured(false));
  }

  useEffect(() => {
    void loadSettings();
    imeiChecksService.history().then(setHistory).catch(() => undefined);
  }, []);

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!valid || !configured) return;
    setLoading(true);
    setError(null);
    try {
      const check = await imeiChecksService.check(digits, findMyAvailable && isApple);
      setResult(check);
      if (!check.cached) setHistory((items) => [check, ...items].slice(0, 30));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      void loadSettings();
      setLoading(false);
    }
  }

  async function openEnacom() {
    try {
      await navigator.clipboard.writeText(digits);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    window.open(ENACOM_URL, '_blank', 'noopener,noreferrer');
  }

  const ui = result ? STATUS_UI[result.status] : null;
  const outOfChecks = configured === true && quota !== null && quota.available === 0;

  return (
    <PageContainer className="space-y-6">
      <SectionTitle
        size="page"
        eyebrow="Equipos / Seguridad"
        title="Verificar IMEI robado"
        description="Antes de tomar un usado en canje o comprarlo, revisá si el IMEI está denunciado como robado o extraviado y si tiene bloqueo de iCloud."
      />

      <form onSubmit={verify} className="max-w-2xl space-y-2">
        <div className="flex gap-2">
          <Input
            autoFocus
            inputMode="numeric"
            className="h-12 flex-1 font-mono text-base"
            value={imei}
            onChange={(e) => {
              setImei(e.target.value);
              setResult(null);
              setCopied(false);
            }}
            placeholder="IMEI de 15 dígitos (marcá *#06#)"
          />
          <Button type="submit" variant="lime" className="h-12 px-6" disabled={!valid || loading || !configured || outOfChecks}>
            {loading ? <LoaderCircle className="size-4 animate-spin" /> : null} Verificar
          </Button>
        </div>
        {findMyAvailable ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={isApple} onChange={(e) => setIsApple(e.target.checked)} />
            Es un iPhone: revisar también si tiene Buscar mi iPhone (bloqueo de iCloud)
          </label>
        ) : null}
        {digits.length === 15 && !valid ? (
          <p className="text-sm text-destructive">Ese IMEI no es válido: revisá que no falte o sobre un dígito.</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Button type="button" variant="outline" size="sm" disabled={!valid} onClick={openEnacom}>
            <ExternalLink className="size-4" /> Verificar en ENACOM (oficial)
          </Button>
          {copied ? <span className="text-muted-foreground">IMEI copiado: pegalo en la página de ENACOM.</span> : null}
        </div>
      </form>

      {configured && quota ? <QuotaBar quota={quota} /> : null}
      {outOfChecks ? (
        <Notice tone="info">Te quedaste sin verificaciones este mes. Contratá un pack prepago y lo habilitamos apenas se acredite el pago; mientras tanto usá el botón de ENACOM.</Notice>
      ) : null}
      {configured && quota && quota.available <= 3 ? (
        <Button variant="outline" size="sm" nativeButton={false} render={<a href={PACK_REQUEST_URL} target="_blank" rel="noopener noreferrer" />}>
          Contratar pack de verificaciones
        </Button>
      ) : null}

      {configured === false ? (
        <Notice tone="info">La verificación automática todavía no está activada. Mientras tanto usá el botón de ENACOM.</Notice>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}

      {result && ui ? (
        <section className="max-w-2xl rounded-sm border border-border bg-card p-5">
          <div className={`flex items-start gap-3 rounded-sm p-4 ${ui.box}`}>
            <StatusIcon status={result.status} />
            <div>
              <p className="text-lg font-semibold">{ui.label}</p>
              <p className="text-sm">{ui.detail}</p>
            </div>
          </div>
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            <div><dt className="text-muted-foreground">IMEI</dt><dd className="font-mono">{result.imei}</dd></div>
            <div><dt className="text-muted-foreground">Equipo</dt><dd>{result.model_name ?? '—'}</dd></div>
            <div>
              <dt className="text-muted-foreground">Bloqueo iCloud / Buscar mi iPhone</dt>
              <dd>{result.icloud_lock === null ? 'No informado' : result.icloud_lock ? <strong className="text-destructive">Activado</strong> : 'Desactivado'}</dd>
            </div>
          </dl>
          {result.icloud_lock ? (
            <p className="mt-3 text-sm text-destructive">Con Buscar mi iPhone activado el equipo no se puede usar ni restaurar: pedí al cliente que cierre sesión de iCloud delante tuyo.</p>
          ) : null}
          <p className="mt-3 text-xs text-muted-foreground">
            {result.cached ? 'Resultado guardado de una verificación reciente (no se volvió a cobrar). ' : ''}
            Consultado el {formatDate(result.created_at, true)}.
          </p>
          <details className="mt-3 text-xs text-muted-foreground">
            <summary className="cursor-pointer">Respuesta completa del proveedor</summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-sm bg-secondary/50 p-3">{JSON.stringify(result.raw, null, 2)}</pre>
          </details>
        </section>
      ) : null}

      {history.length ? (
        <section className="max-w-2xl rounded-sm border border-border bg-card p-5">
          <h2 className="font-medium">Últimas verificaciones</h2>
          <ul className="mt-3 divide-y divide-border">
            {history.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => setResult(item)} className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left text-sm hover:text-primary">
                  <span>
                    <span className="font-mono">{item.imei}</span>
                    <span className="block text-xs text-muted-foreground">{item.model_name ?? 'Modelo no informado'} · {formatDate(item.created_at, true)}</span>
                  </span>
                  <Badge variant={STATUS_UI[item.status].variant}>{STATUS_UI[item.status].label}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageContainer>
  );
}

function QuotaBar({ quota }: { quota: ImeiQuota }) {
  const percent = quota.monthlyIncluded ? Math.min(100, Math.round((quota.usedPeriod / quota.monthlyIncluded) * 100)) : 100;
  const low = quota.available <= 3;
  return (
    <section className="max-w-2xl rounded-sm border border-border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p>
          <strong>{quota.usedPeriod}</strong> de {quota.monthlyIncluded} verificaciones del plan usadas este mes
          {quota.extraBalance ? <> · <strong>{quota.extraBalance}</strong> extra de packs</> : null}
        </p>
        <span className={low ? 'font-medium text-destructive' : 'text-muted-foreground'}>{quota.available} disponibles</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
        <div className={`h-full rounded-full ${percent >= 100 ? 'bg-warning' : 'bg-primary'}`} style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        El cupo del plan se renueva el {formatDate(quota.periodEnd)}. Los packs extra no vencen. Repetir un IMEI dentro de 24 h no descuenta.
      </p>
    </section>
  );
}

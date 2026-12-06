'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DollarSign, LoaderCircle, RefreshCw } from 'lucide-react';

import { Field, Kpi, Notice, errorMessage } from '@/components/apple/fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { ars, formatDate } from '@/lib/apple';
import { exchangeRateService, type ExchangeRateEntry, type MarketRate } from '@/services/apple/apple.service';

const SOURCE_LABELS: Record<string, string> = {
  MANUAL: 'Manual',
  OFICIAL: 'Oficial',
  BLUE: 'Blue',
  BOLSA: 'MEP',
  CONTADOCONLIQUI: 'CCL',
  TARJETA: 'Tarjeta',
  CRIPTO: 'Cripto',
};

export default function ExchangeRatePage() {
  const { user } = useAuthSession();
  const [current, setCurrent] = useState<ExchangeRateEntry | null>(null);
  const [history, setHistory] = useState<ExchangeRateEntry[]>([]);
  const [market, setMarket] = useState<MarketRate[]>([]);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [manual, setManual] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canManage = user?.permissions.includes('apple.exchange_rate.manage') ?? false;

  const load = useCallback(async () => {
    try {
      const result = await exchangeRateService.current();
      setCurrent(result.current);
      setHistory(result.history);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, []);

  const loadMarket = useCallback(async () => {
    setLoadingMarket(true);
    setMarketError(null);
    try {
      setMarket(await exchangeRateService.market());
    } catch (reason) {
      setMarketError(errorMessage(reason));
    } finally {
      setLoadingMarket(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
      void loadMarket();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, loadMarket]);

  async function save(rate: number, source: string) {
    setSaving(true);
    setError(null);
    try {
      await exchangeRateService.set(rate, source);
      setNotice(`Cotización actualizada a ${ars(rate)}. Todos los precios en pesos se recalculan al instante.`);
      setManual('');
      await load();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  function submitManual(event: FormEvent) {
    event.preventDefault();
    const value = Number(manual);
    if (value > 0) void save(value, 'MANUAL');
  }

  return (
    <PageContainer className="space-y-6">
      <SectionTitle size="page" eyebrow="Apple / Precios" title="Cotización del dólar" description="Cargás tus precios en USD una sola vez. PAMPA los pasa a pesos con la cotización que elijas acá." />

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Cotización vigente" value={current ? ars(current.rate) : 'Sin cargar'} detail={current ? `${SOURCE_LABELS[current.source] ?? current.source} · ${formatDate(current.created_at, true)}` : 'Cargala para vender equipos'} tone={current ? undefined : 'warning'} />
        <Kpi label="USD 100 son" value={current ? ars(Number(current.rate) * 100) : '—'} />
        <Kpi label="USD 1.000 son" value={current ? ars(Number(current.rate) * 1000) : '—'} />
      </div>

      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}

      <section className="rounded-sm border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-medium">Cotizaciones del mercado</h2>
            <p className="text-sm text-muted-foreground">Precio de venta en tiempo real. Elegí cuál usar con un clic.</p>
          </div>
          <Button variant="outline" size="sm" disabled={loadingMarket} onClick={() => void loadMarket()}>
            <RefreshCw className={`size-4 ${loadingMarket ? 'animate-spin' : ''}`} /> Actualizar
          </Button>
        </div>
        {marketError ? <div className="mt-4"><Notice tone="info">{marketError} Podés cargarla a mano abajo.</Notice></div> : null}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {market.map((item) => (
            <div key={item.source} className="flex items-center justify-between rounded-sm border border-border p-4">
              <div>
                <p className="text-sm text-muted-foreground">{item.name}</p>
                <p className="text-xl font-semibold tracking-tight">{item.sell ? ars(item.sell) : '—'}</p>
                <p className="text-xs text-muted-foreground">Compra {item.buy ? ars(item.buy) : '—'}</p>
              </div>
              {canManage && item.sell ? (
                <Button variant={current?.source === item.source ? 'lime' : 'outline'} size="sm" disabled={saving} onClick={() => void save(item.sell!, item.source)}>
                  Usar
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {canManage ? (
          <section className="rounded-sm border border-border bg-card p-5">
            <h2 className="font-medium">Cotización propia</h2>
            <p className="text-sm text-muted-foreground">Si trabajás con un dólar propio (por ejemplo, blue + margen), cargalo acá.</p>
            <form onSubmit={submitManual} className="mt-4 flex items-end gap-2">
              <Field label="1 USD =" className="flex-1">
                <Input type="number" min={1} step="0.01" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="1250" />
              </Field>
              <Button type="submit" variant="lime" disabled={saving || !(Number(manual) > 0)}>
                {saving ? <LoaderCircle className="size-4 animate-spin" /> : <DollarSign className="size-4" />} Guardar
              </Button>
            </form>
          </section>
        ) : null}
        <section className="rounded-sm border border-border bg-card p-5">
          <h2 className="font-medium">Historial</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {history.length ? history.map((entry) => (
              <li key={entry.id} className="flex justify-between py-2">
                <span className="text-muted-foreground">
                  {formatDate(entry.created_at, true)} · {SOURCE_LABELS[entry.source] ?? entry.source}
                  {entry.user ? ` · ${entry.user.first_name}` : ''}
                </span>
                <span className="font-medium">{ars(entry.rate)}</span>
              </li>
            )) : <li className="py-2 text-muted-foreground">Sin registros todavía.</li>}
          </ul>
        </section>
      </div>
    </PageContainer>
  );
}

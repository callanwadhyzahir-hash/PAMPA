'use client';

import { Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoaderCircle, Package, RefreshCcw, ScanLine, ShieldCheck, ShoppingCart, Trash2, UserRound, X } from 'lucide-react';

import { DeviceImage } from '@/components/apple/device-image';
import { Field, Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { useUsdRate, useWarehouses, useWarrantySettings } from '@/components/apple/hooks';
import { EMPTY_TRADE_IN, TradeInFields, toTradeInInput, tradeInError, type TradeInState } from '@/components/apple/trade-in-fields';
import { SectionTitle } from '@/components/dashboard/section-title';
import { PageContainer } from '@/components/layout/page-container';
import { LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthSession } from '@/hooks/use-auth-session';
import { CONDITION_LABELS, ars, deviceName, toArs, usd } from '@/lib/apple';
import { branchesService } from '@/services/administration/branches.service';
import type { BranchDetail } from '@/services/administration/types';
import { devicesService, type Device } from '@/services/apple/apple.service';
import { productsService, type Product } from '@/services/catalog/products.service';
import { clientsService, type Client } from '@/services/commercial/clients.service';
import { paymentsService, salesService } from '@/services/commercial/sales.service';

type PriceList = 'RETAIL' | 'WHOLESALE';

interface AccessoryLine {
  product: Product;
  quantity: number;
}

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'BANK_TRANSFER', label: 'Transferencia' },
  { value: 'DEBIT_CARD', label: 'Débito' },
  { value: 'CREDIT_CARD', label: 'Crédito' },
  { value: 'MERCADO_PAGO_MANUAL', label: 'Mercado Pago' },
  { value: 'OTHER', label: 'Otro (USD billete, cripto…)' },
];

function clientLabel(client: Client) {
  return client.business_name || [client.first_name, client.last_name].filter(Boolean).join(' ') || client.code;
}

function devicePrice(device: Device, priceList: PriceList) {
  return priceList === 'WHOLESALE' && device.wholesale_price_usd ? Number(device.wholesale_price_usd) : Number(device.price_usd);
}

function SellDevicePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const { rate, loaded: rateLoaded } = useUsdRate();
  const warehouses = useWarehouses();
  const scanRef = useRef<HTMLInputElement>(null);
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [branchId, setBranchId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [priceList, setPriceList] = useState<PriceList>('RETAIL');
  const [scan, setScan] = useState('');
  const [matches, setMatches] = useState<Device[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [accessorySearch, setAccessorySearch] = useState('');
  const [accessoryResults, setAccessoryResults] = useState<Product[]>([]);
  const [accessories, setAccessories] = useState<AccessoryLine[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [clientResults, setClientResults] = useState<Client[]>([]);
  const [client, setClient] = useState<Client | null>(null);
  const [withTradeIn, setWithTradeIn] = useState(false);
  const [tradeIn, setTradeIn] = useState<TradeInState>(EMPTY_TRADE_IN);
  const [method, setMethod] = useState('CASH');
  const [payNow, setPayNow] = useState(true);
  const warrantySettings = useWarrantySettings();
  const [warrantyOverrides, setWarrantyOverrides] = useState<Record<string, string>>({});
  const [printWarranty, setPrintWarranty] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wholesaleEnabled = user?.company.businessProfile?.salesChannel !== 'RETAIL';
  const tradeInsEnabled = user?.company.businessProfile?.acceptsTradeIns !== false;

  useEffect(() => {
    branchesService
      .list()
      .then((items) => {
        setBranches(items);
        setBranchId((current) => current || items.find((branch) => branch.is_main)?.id || items[0]?.id || '');
      })
      .catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    const options = warehouses.filter((warehouse) => warehouse.branch_id === branchId);
    const timer = window.setTimeout(() => {
      setWarehouseId((current) => (options.some((w) => w.id === current) ? current : options.find((w) => w.is_main)?.id || options[0]?.id || ''));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [branchId, warehouses]);

  // Preselect a device when coming from its detail page (?device=<id>).
  useEffect(() => {
    const deviceId = searchParams.get('device');
    if (!deviceId) return;
    devicesService
      .get(deviceId)
      .then((device) => {
        if (device.status === 'IN_STOCK' || device.status === 'RESERVED') {
          setDevices((current) => (current.some((d) => d.id === device.id) ? current : [...current, device]));
        }
      })
      .catch(() => undefined);
  }, [searchParams]);

  useEffect(() => {
    const term = accessorySearch.trim();
    if (term.length < 2) {
      const timer = window.setTimeout(() => setAccessoryResults([]), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      productsService
        .list({ search: term, isActive: true, limit: 6 })
        .then((page) => setAccessoryResults(page.items))
        .catch(() => setAccessoryResults([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [accessorySearch]);

  useEffect(() => {
    const term = clientSearch.trim();
    if (term.length < 2) {
      const timer = window.setTimeout(() => setClientResults([]), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      clientsService
        .list(term)
        .then((items) => setClientResults(items.slice(0, 6)))
        .catch(() => setClientResults([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [clientSearch]);

  /** Warranty a unit gets if the seller does not change it: its own, else the shop default. */
  function defaultWarrantyDays(device: Device): number | null {
    if (device.warranty_days !== null) return device.warranty_days;
    return warrantySettings ? warrantySettings.days[device.condition] : null;
  }

  function addDevice(device: Device) {
    if (device.status !== 'IN_STOCK' && device.status !== 'RESERVED') {
      setError(`${device.model} no está disponible (estado: ${device.status}).`);
      return;
    }
    setDevices((current) => (current.some((d) => d.id === device.id) ? current : [...current, device]));
    setMatches([]);
    setScan('');
    setError(null);
    scanRef.current?.focus();
  }

  async function lookup(event: FormEvent) {
    event.preventDefault();
    const term = scan.trim();
    if (!term) return;
    setError(null);
    try {
      const found = await devicesService.list({ status: 'ON_HAND', search: term.replace(/\s/g, '') });
      const available = found.filter((device) => device.status === 'IN_STOCK' || device.status === 'RESERVED');
      if (available.length === 1) addDevice(available[0]);
      else if (!available.length) setError(`No hay equipos disponibles que coincidan con "${term}".`);
      else setMatches(available.slice(0, 8));
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  const totals = useMemo(() => {
    const devicesUsd = devices.reduce((sum, device) => sum + devicePrice(device, priceList), 0);
    const devicesArs = devices.reduce((sum, device) => sum + (toArs(devicePrice(device, priceList), rate) ?? 0), 0);
    const accessoriesArs = accessories.reduce(
      (sum, line) => sum + Number(line.product.sale_price) * (1 + Number(line.product.tax_rate) / 100) * line.quantity,
      0,
    );
    const total = devicesArs + accessoriesArs;
    const tradeInAmount = withTradeIn ? Number(tradeIn.amount) || 0 : 0;
    return { devicesUsd, devicesArs, accessoriesArs, total, tradeInAmount, toPay: Math.max(0, total - tradeInAmount) };
  }, [devices, accessories, priceList, rate, withTradeIn, tradeIn.amount]);

  async function submit() {
    if (!devices.length && !accessories.length) return setError('Agregá al menos un equipo.');
    if (!branchId || !warehouseId) return setError('Elegí sucursal y depósito.');
    if (devices.length && !rate) return setError('Cargá la cotización del dólar antes de vender.');
    if (withTradeIn) {
      const problem = tradeInError(tradeIn);
      if (problem) return setError(problem);
    }
    setSaving(true);
    setError(null);
    let saleId: string | null = null;
    try {
      const draft = await salesService.create({
        branchId,
        warehouseId,
        clientId: client?.id,
        items: [
          ...devices.map((device) => {
            const override = warrantyOverrides[device.id];
            return {
              deviceId: device.id,
              priceList,
              ...(override !== undefined && override !== '' ? { warrantyDays: Number(override) } : {}),
            };
          }),
          ...accessories.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
        ],
      });
      saleId = draft.id;
      const confirmed = await salesService.confirm(draft.id);
      const total = Number(confirmed.total);
      const items: Array<{ method: string; amount: number; tradeIn?: ReturnType<typeof toTradeInInput> }> = [];
      if (withTradeIn) {
        items.push({ method: 'TRADE_IN', amount: Math.min(total, Number(tradeIn.amount)), tradeIn: toTradeInInput(tradeIn) });
      }
      const rest = Math.round((total - (items[0]?.amount ?? 0)) * 100) / 100;
      if (payNow && rest > 0) items.push({ method, amount: rest });
      if (items.length) await paymentsService.create(draft.id, { items });
      router.push(`/dashboard/sales/${draft.id}${printWarranty && devices.length ? '?print=warranty' : ''}`);
    } catch (reason) {
      setError(
        saleId
          ? `La venta se creó pero falló un paso: ${errorMessage(reason)}. Revisala en Ventas.`
          : errorMessage(reason),
      );
      if (saleId) router.push(`/dashboard/sales/${saleId}`);
    } finally {
      setSaving(false);
    }
  }

  const branchWarehouses = warehouses.filter((warehouse) => warehouse.branch_id === branchId);

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <SectionTitle size="page" eyebrow="Apple / Ventas" title="Vender equipo" description="Escaneá el IMEI, sumá accesorios, tomá un usado en parte de pago y cobrá en un solo paso." />
        <div className="flex gap-2">
          <select className={`${selectClass} w-44`} value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Sucursal">
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
          <select className={`${selectClass} w-44`} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} aria-label="Depósito">
            {branchWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
          </select>
        </div>
      </div>

      {rateLoaded && !rate ? (
        <Notice>
          No hay cotización del dólar cargada. <Link className="font-medium underline" href="/dashboard/apple/exchange-rate">Cargala acá</Link> para poder vender equipos.
        </Notice>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <section className="rounded-sm border border-border bg-card p-5">
            <form onSubmit={lookup} className="flex gap-2">
              <div className="relative flex-1">
                <ScanLine className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input ref={scanRef} autoFocus className="h-11 pl-9 font-mono" value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Escaneá o escribí IMEI, serie o modelo y Enter" />
              </div>
              <Button type="submit" variant="lime" className="h-11">Agregar</Button>
            </form>
            {matches.length ? (
              <ul className="mt-3 divide-y divide-border rounded-sm border border-border">
                {matches.map((device) => (
                  <li key={device.id}>
                    <button type="button" onClick={() => addDevice(device)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-secondary/50">
                      <span>{deviceName(device)} <span className="font-mono text-xs text-muted-foreground">{device.imei ?? device.serial_number}</span></span>
                      <span>{usd(devicePrice(device, priceList))}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="mt-5 space-y-2">
              {!devices.length && !accessories.length ? (
                <p className="rounded-sm border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  Todavía no agregaste equipos. <Link className="text-primary hover:underline" href="/dashboard/apple/devices">Ver stock</Link>
                </p>
              ) : null}
              {devices.map((device) => (
                <div key={device.id} className="flex items-center justify-between gap-3 rounded-sm border border-border p-3">
                  <DeviceImage device={device} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{deviceName(device)}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{device.imei ?? device.serial_number}</span> · {CONDITION_LABELS[device.condition]}
                      {device.battery_health !== null ? ` · batería ${device.battery_health}%` : ''}
                    </p>
                    <label className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <ShieldCheck className="size-3.5 text-success" /> Garantía
                      <Input
                        type="number"
                        min={0}
                        max={3650}
                        className="h-7 w-20 text-xs"
                        value={warrantyOverrides[device.id] ?? (defaultWarrantyDays(device)?.toString() ?? '')}
                        onChange={(e) => setWarrantyOverrides((current) => ({ ...current, [device.id]: e.target.value }))}
                        aria-label={`Días de garantía de ${device.model}`}
                      />
                      días{warrantyOverrides[device.id] === '0' ? ' (sin garantía)' : ''}
                    </label>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="font-medium">{usd(devicePrice(device, priceList))}</p>
                      <p className="text-xs text-muted-foreground">{ars(toArs(devicePrice(device, priceList), rate))}</p>
                    </div>
                    <Button variant="ghost" size="icon" aria-label="Quitar" onClick={() => setDevices((current) => current.filter((d) => d.id !== device.id))}>
                      <X className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
              {accessories.map((line) => (
                <div key={line.product.id} className="flex items-center justify-between gap-3 rounded-sm border border-border p-3">
                  <div className="flex items-center gap-2">
                    <Package className="size-4 text-muted-foreground" />
                    <span className="text-sm">{line.product.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={1}
                      className="h-8 w-16"
                      value={line.quantity}
                      onChange={(e) => setAccessories((current) => current.map((item) => (item.product.id === line.product.id ? { ...item, quantity: Math.max(1, Number(e.target.value) || 1) } : item)))}
                    />
                    <span className="w-28 text-right text-sm">{ars(Number(line.product.sale_price) * (1 + Number(line.product.tax_rate) / 100) * line.quantity)}</span>
                    <Button variant="ghost" size="icon" aria-label="Quitar" onClick={() => setAccessories((current) => current.filter((item) => item.product.id !== line.product.id))}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="relative mt-4">
              <Input value={accessorySearch} onChange={(e) => setAccessorySearch(e.target.value)} placeholder="+ Sumar accesorio (funda, cargador, vidrio…)" />
              {accessoryResults.length ? (
                <ul className="absolute z-10 mt-1 w-full divide-y divide-border rounded-sm border border-border bg-card shadow-lg">
                  {accessoryResults.map((product) => (
                    <li key={product.id}>
                      <button
                        type="button"
                        className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-secondary/50"
                        onClick={() => {
                          setAccessories((current) => (current.some((line) => line.product.id === product.id) ? current : [...current, { product, quantity: 1 }]));
                          setAccessorySearch('');
                          setAccessoryResults([]);
                        }}
                      >
                        <span>{product.name}</span>
                        <span className="text-muted-foreground">{ars(Number(product.sale_price) * (1 + Number(product.tax_rate) / 100))}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>

          {tradeInsEnabled ? (
          <section className="rounded-sm border border-border bg-card p-5">
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={withTradeIn} onChange={(e) => setWithTradeIn(e.target.checked)} />
              <RefreshCcw className="size-4" /> Recibe un equipo usado en parte de pago (plan canje)
            </label>
            {withTradeIn ? (
              <div className="mt-4">
                <TradeInFields value={tradeIn} onChange={setTradeIn} rate={rate} />
                <p className="mt-3 text-xs text-muted-foreground">El usado entra automáticamente a tu stock como “Usado – plan canje”, con costo igual a lo que le tomaste.</p>
              </div>
            ) : null}
          </section>
          ) : null}
        </div>

        <aside className="space-y-5">
          <section className="rounded-sm border border-border bg-card p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Cliente</p>
            {client ? (
              <div className="mt-2 flex items-center justify-between rounded-sm bg-secondary/50 p-3">
                <span className="flex items-center gap-2 text-sm"><UserRound className="size-4" /> {clientLabel(client)}</span>
                <Button variant="ghost" size="sm" onClick={() => setClient(null)}>Cambiar</Button>
              </div>
            ) : (
              <div className="relative mt-2">
                <Input value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} placeholder="Buscar cliente (vacío = consumidor final)" />
                {clientResults.length ? (
                  <ul className="absolute z-10 mt-1 w-full divide-y divide-border rounded-sm border border-border bg-card shadow-lg">
                    {clientResults.map((item) => (
                      <li key={item.id}>
                        <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-secondary/50" onClick={() => { setClient(item); setClientSearch(''); setClientResults([]); }}>
                          {clientLabel(item)}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="mt-1.5 text-xs text-muted-foreground">Con cliente cargado, el certificado de garantía sale a su nombre.</p>
              </div>
            )}

            {wholesaleEnabled ? (
              <div className="mt-5">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Lista de precios</p>
                <div className="mt-2 grid grid-cols-2 gap-1 rounded-sm border border-border p-1">
                  {(['RETAIL', 'WHOLESALE'] as const).map((list) => (
                    <button
                      key={list}
                      type="button"
                      onClick={() => setPriceList(list)}
                      className={`rounded-sm px-3 py-1.5 text-sm ${priceList === list ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      {list === 'RETAIL' ? 'Minorista' : 'Mayorista'}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          <section className="space-y-3 rounded-sm border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Resumen</p>
              {rate ? <Badge variant="neutral">Dólar {ars(rate)}</Badge> : null}
            </div>
            {devices.length ? (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{devices.length} equipo{devices.length > 1 ? 's' : ''} ({usd(totals.devicesUsd)})</span>
                <span>{ars(totals.devicesArs)}</span>
              </div>
            ) : null}
            {accessories.length ? (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Accesorios</span>
                <span>{ars(totals.accessoriesArs)}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-border pt-2 font-medium">
              <span>Total</span>
              <span>{ars(totals.total)}</span>
            </div>
            {withTradeIn && totals.tradeInAmount ? (
              <div className="flex justify-between text-sm text-success">
                <span>Equipo en parte de pago</span>
                <span>-{ars(totals.tradeInAmount)}</span>
              </div>
            ) : null}
            <div className="flex items-end justify-between rounded-sm bg-primary/10 p-3">
              <span className="text-sm">A cobrar</span>
              <span className="text-2xl font-semibold tracking-tight">{ars(totals.toPay)}</span>
            </div>
            {rate && totals.toPay ? <p className="text-right text-xs text-muted-foreground">≈ {usd(totals.toPay / rate)}</p> : null}

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={payNow} onChange={(e) => setPayNow(e.target.checked)} />
              Registrar el cobro ahora
            </label>
            {payNow ? (
              <Field label="Medio de pago">
                <select className={selectClass} value={method} onChange={(e) => setMethod(e.target.value)}>
                  {PAYMENT_METHODS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </Field>
            ) : (
              <p className="text-xs text-muted-foreground">La venta queda confirmada con saldo pendiente (cuenta corriente o seña).</p>
            )}

            {devices.length ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={printWarranty} onChange={(e) => setPrintWarranty(e.target.checked)} />
                Imprimir la garantía al confirmar
              </label>
            ) : null}

            {error ? <Notice>{error}</Notice> : null}

            <Button variant="lime" className="h-11 w-full" disabled={saving || (!devices.length && !accessories.length)} onClick={() => void submit()}>
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
              Confirmar venta
            </Button>
            <p className="text-center text-xs text-muted-foreground">El total final lo calcula el sistema con la cotización vigente.</p>
          </section>
        </aside>
      </div>
    </PageContainer>
  );
}

export default function SellDevicePageWrapper() {
  return (
    <Suspense fallback={<LoadingState label="Cargando" />}>
      <SellDevicePage />
    </Suspense>
  );
}

'use client';

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, Copy, ExternalLink, LoaderCircle, MessageCircle, Package, Printer, Receipt, Trash2, X } from 'lucide-react';

import { Field, Kpi, Notice, PrintSheet, errorMessage, selectClass } from '@/components/apple/fields';
import { useWarehouses } from '@/components/apple/hooks';
import { PageContainer } from '@/components/layout/page-container';
import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuthSession } from '@/hooks/use-auth-session';
import {
  INTAKE_CHECKLIST,
  REPAIR_STATUS_FLOW,
  REPAIR_STATUS_LABELS,
  REPAIR_STATUS_VARIANT,
  ars,
  formatDate,
  orderNumber,
  trackingUrl,
  whatsappLink,
} from '@/lib/apple';
import { repairsService, type RepairOrderDetail, type RepairStatus } from '@/services/apple/apple.service';
import { productsService, type Product } from '@/services/catalog/products.service';
import { companiesService } from '@/services/company/companies.service';

const CLOSED: RepairStatus[] = ['DELIVERED', 'CANCELLED'];

function whatsappText(order: RepairOrderDetail, shop: string): string {
  const firstName = order.customer_name.split(' ')[0];
  const link = trackingUrl(order.tracking_token);
  const amount = order.final_amount ?? order.estimate_amount;
  switch (order.status) {
    case 'WAITING_APPROVAL':
      return `Hola ${firstName}! Te escribimos de ${shop}. Ya diagnosticamos tu ${order.device_model}${order.diagnosis ? `: ${order.diagnosis}` : ''}. El presupuesto es ${ars(amount)}. ¿Lo aprobás? Seguimiento: ${link}`;
    case 'READY':
      return `Hola ${firstName}! Tu ${order.device_model} ya está listo para retirar en ${shop}${amount && !order.is_warranty ? ` (total ${ars(amount)})` : ''}. Orden ${orderNumber(order.order_number)}. ${link}`;
    case 'DELIVERED':
      return `Gracias por elegirnos, ${firstName}! Tu reparación tiene ${order.warranty_days} días de garantía. Cualquier cosa escribinos. ${shop}`;
    default:
      return `Hola ${firstName}! Recibimos tu ${order.device_model} en ${shop} (orden ${orderNumber(order.order_number)}). Podés seguir el estado acá: ${link}`;
  }
}

function RepairDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const warehouses = useWarehouses();
  const [order, setOrder] = useState<RepairOrderDetail | null>(null);
  const [shop, setShop] = useState<{ name: string; phone: string | null; tax_id: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(searchParams.get('created') ? 'Orden creada. Imprimí el comprobante o mandale el seguimiento por WhatsApp.' : null);
  const [note, setNote] = useState('');
  const [noteVisible, setNoteVisible] = useState(false);
  const [edit, setEdit] = useState({ diagnosis: '', estimateAmount: '', finalAmount: '', technicianName: '', promisedAt: '' });
  const [partSearch, setPartSearch] = useState('');
  const [partResults, setPartResults] = useState<Product[]>([]);
  const [partQuantity, setPartQuantity] = useState('1');
  const [chargeWarehouse, setChargeWarehouse] = useState('');
  const [copied, setCopied] = useState(false);
  const canManage = user?.permissions.includes('apple.repairs.manage') ?? false;
  const canCharge = user?.permissions.includes('sales.create') ?? false;

  const apply = useCallback((next: RepairOrderDetail) => {
    setOrder(next);
    setEdit({
      diagnosis: next.diagnosis ?? '',
      estimateAmount: next.estimate_amount ? String(Number(next.estimate_amount)) : '',
      finalAmount: next.final_amount ? String(Number(next.final_amount)) : '',
      technicianName: next.technician_name ?? '',
      promisedAt: next.promised_at ? next.promised_at.slice(0, 10) : '',
    });
  }, []);

  const load = useCallback(async () => {
    try {
      apply(await repairsService.get(params.id));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [apply, params.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    companiesService.getCurrent().then(setShop).catch(() => setShop(null));
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const term = partSearch.trim();
    if (term.length < 2) {
      const timer = window.setTimeout(() => setPartResults([]), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      productsService.list({ search: term, isActive: true, limit: 6 }).then((page) => setPartResults(page.items)).catch(() => setPartResults([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [partSearch]);

  async function run(action: () => Promise<RepairOrderDetail | void>, success?: string) {
    setSaving(true);
    setError(null);
    try {
      const result = await action();
      if (result) apply(result);
      else await load();
      if (success) setNotice(success);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  function changeStatus(status: RepairStatus) {
    if (!order) return;
    if (status === 'CANCELLED' && !window.confirm('¿Cancelar la orden? Los repuestos usados vuelven al stock.')) return;
    void run(() => repairsService.changeStatus(order.id, status), `Estado: ${REPAIR_STATUS_LABELS[status]}.`);
  }

  function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!order) return;
    void run(
      () =>
        repairsService.update(order.id, {
          diagnosis: edit.diagnosis.trim() || undefined,
          estimateAmount: edit.estimateAmount ? Number(edit.estimateAmount) : undefined,
          finalAmount: edit.finalAmount ? Number(edit.finalAmount) : undefined,
          technicianName: edit.technicianName.trim() || undefined,
          promisedAt: edit.promisedAt ? new Date(`${edit.promisedAt}T19:00:00`).toISOString() : undefined,
        }),
      'Cambios guardados.',
    );
  }

  function addNote(event: FormEvent) {
    event.preventDefault();
    if (!order || !note.trim()) return;
    void run(async () => {
      const result = await repairsService.addNote(order.id, note.trim(), noteVisible);
      setNote('');
      return result;
    });
  }

  function addPart(product: Product) {
    if (!order) return;
    setPartSearch('');
    setPartResults([]);
    void run(() => repairsService.addPart(order.id, { productId: product.id, quantity: Number(partQuantity) || 1 }), `Repuesto descontado del stock: ${product.name}.`);
  }

  function charge() {
    if (!order) return;
    const warehouse = warehouses.find((w) => w.id === (chargeWarehouse || order.warehouse?.id)) ?? warehouses.find((w) => w.branch_id === order.branch?.id) ?? warehouses[0];
    if (!warehouse) return setError('No hay depósitos configurados.');
    void run(async () => {
      const sale = await repairsService.charge(order.id, warehouse.branch_id, warehouse.id);
      router.push(`/dashboard/sales/${sale.id}`);
    });
  }

  async function copyLink() {
    if (!order) return;
    await navigator.clipboard.writeText(trackingUrl(order.tracking_token));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  if (loading) return <LoadingState label="Cargando orden" />;
  if (!order) return <ErrorState title="Orden no disponible" description={error ?? 'No encontramos la orden.'} />;

  const closed = CLOSED.includes(order.status);
  const amount = order.final_amount ?? order.estimate_amount;
  const currentIndex = REPAIR_STATUS_FLOW.indexOf(order.status);
  const shopName = shop?.name ?? 'nuestro local';
  const wa = whatsappLink(order.customer_phone ?? order.client?.phone, whatsappText(order, shopName));
  const checklist = order.intake_checklist ?? {};

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div>
          <Link href="/dashboard/apple/repairs" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Servicio técnico
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-heading font-medium tracking-tight">{orderNumber(order.order_number)}</h1>
            <Badge variant={REPAIR_STATUS_VARIANT[order.status]}>{REPAIR_STATUS_LABELS[order.status]}</Badge>
            {order.is_warranty ? <Badge variant="success">Garantía</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {order.customer_name}{order.customer_phone ? ` · ${order.customer_phone}` : ''} · ingresó {formatDate(order.received_at, true)}
          </p>
          <p className="text-sm">{order.device_model}{order.device_color ? ` · ${order.device_color}` : ''}{order.imei ? <span className="ml-1 font-mono text-muted-foreground">IMEI {order.imei}</span> : null}</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {wa ? (
            <Button variant="lime" nativeButton={false} render={<a href={wa} target="_blank" rel="noreferrer" />}>
              <MessageCircle className="size-4" /> WhatsApp
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => void copyLink()}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copiado' : 'Link de seguimiento'}
          </Button>
          <Button variant="outline" nativeButton={false} render={<a href={`/r/${order.tracking_token}`} target="_blank" rel="noreferrer" />}>
            <ExternalLink className="size-4" />
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" /> Comprobante
          </Button>
        </div>
      </div>

      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {error ? <Notice>{error}</Notice> : null}

      {/* Status stepper */}
      <section className="rounded-sm border border-border bg-card p-4">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {REPAIR_STATUS_FLOW.map((status, index) => {
            const done = order.status !== 'CANCELLED' && index <= currentIndex;
            const isCurrent = status === order.status;
            return (
              <li key={status}>
                <button
                  type="button"
                  disabled={!canManage || closed || saving || isCurrent}
                  onClick={() => changeStatus(status)}
                  className={`w-full rounded-sm border px-2 py-2 text-left text-xs transition-colors disabled:cursor-default ${isCurrent ? 'border-primary bg-primary/15 font-medium text-primary' : done ? 'border-success/30 bg-success-bg text-success' : 'border-border text-muted-foreground hover:border-primary hover:text-foreground'}`}
                >
                  <span className="block text-[10px] uppercase opacity-70">Paso {index + 1}</span>
                  {REPAIR_STATUS_LABELS[status]}
                </button>
              </li>
            );
          })}
        </ol>
        {canManage && !closed ? (
          <div className="mt-3 flex justify-end">
            <Button variant="ghost" size="sm" className="text-destructive" disabled={saving} onClick={() => changeStatus('CANCELLED')}>
              <X className="size-4" /> Cancelar orden
            </Button>
          </div>
        ) : null}
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label={order.final_amount ? 'Importe final' : 'Presupuesto'} value={order.is_warranty && !amount ? 'Sin cargo' : ars(amount)} />
        <Kpi label="Costo de repuestos" value={ars(order.parts_cost)} />
        <Kpi label={order.sale ? 'Ganancia' : 'Ganancia estimada'} value={order.profit !== null ? ars(order.profit) : '—'} tone={order.profit !== null && Number(order.profit) >= 0 ? 'success' : undefined} />
        <Kpi label="Fecha prometida" value={order.promised_at ? formatDate(order.promised_at) : '—'} detail={order.ready_at ? `Listo ${formatDate(order.ready_at)}` : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Diagnóstico y presupuesto</CardTitle></CardHeader>
            <CardContent>
              <p className="mb-4 rounded-sm bg-secondary/50 p-3 text-sm"><span className="text-muted-foreground">Falla reportada: </span>{order.reported_issue}</p>
              <form onSubmit={saveEdit} className="grid gap-4 sm:grid-cols-2">
                <Field label="Diagnóstico" className="sm:col-span-2">
                  <Textarea rows={3} disabled={!canManage || closed} value={edit.diagnosis} onChange={(e) => setEdit({ ...edit, diagnosis: e.target.value })} />
                </Field>
                <Field label="Presupuesto (ARS)">
                  <Input type="number" min={0} step="0.01" disabled={!canManage || closed} value={edit.estimateAmount} onChange={(e) => setEdit({ ...edit, estimateAmount: e.target.value })} />
                </Field>
                <Field label="Importe final (ARS)" hint="Si lo dejás vacío se cobra el presupuesto.">
                  <Input type="number" min={0} step="0.01" disabled={!canManage || closed} value={edit.finalAmount} onChange={(e) => setEdit({ ...edit, finalAmount: e.target.value })} />
                </Field>
                <Field label="Técnico">
                  <Input disabled={!canManage || closed} value={edit.technicianName} onChange={(e) => setEdit({ ...edit, technicianName: e.target.value })} />
                </Field>
                <Field label="Fecha prometida">
                  <Input type="date" disabled={!canManage || closed} value={edit.promisedAt} onChange={(e) => setEdit({ ...edit, promisedAt: e.target.value })} />
                </Field>
                {canManage && !closed ? (
                  <div className="sm:col-span-2">
                    <Button type="submit" variant="outline" disabled={saving}>Guardar</Button>
                  </div>
                ) : null}
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Repuestos usados</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {order.repair_order_part.length ? (
                <ul className="divide-y divide-border rounded-sm border border-border text-sm">
                  {order.repair_order_part.map((part) => (
                    <li key={part.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="flex items-center gap-2"><Package className="size-4 text-muted-foreground" />{part.product_name} × {Number(part.quantity)}</span>
                      <span className="flex items-center gap-2">
                        <span className="text-muted-foreground">{ars(Number(part.unit_cost) * Number(part.quantity))}</span>
                        {canManage && !closed ? (
                          <Button variant="ghost" size="icon" aria-label="Quitar repuesto" disabled={saving} onClick={() => void run(() => repairsService.removePart(order.id, part.id), 'Repuesto devuelto al stock.')}>
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">Sin repuestos cargados.</p>}
              {canManage && !closed ? (
                <div className="relative flex gap-2">
                  <Input className="flex-1" value={partSearch} onChange={(e) => setPartSearch(e.target.value)} placeholder="Buscar repuesto en tu stock (pantalla, batería…)" />
                  <Input className="w-20" type="number" min={1} value={partQuantity} onChange={(e) => setPartQuantity(e.target.value)} aria-label="Cantidad" />
                  {partResults.length ? (
                    <ul className="absolute top-full z-10 mt-1 w-full divide-y divide-border rounded-sm border border-border bg-card shadow-lg">
                      {partResults.map((product) => (
                        <li key={product.id}>
                          <button type="button" className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-secondary/50" onClick={() => addPart(product)}>
                            <span>{product.name}</span>
                            <span className="text-muted-foreground">costo {ars(product.cost)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Estado al ingresar</CardTitle></CardHeader>
            <CardContent>
              <div className="grid gap-2 text-sm sm:grid-cols-3">
                {INTAKE_CHECKLIST.map((item) => (
                  <span key={item.key} className={`flex items-center gap-1.5 ${checklist[item.key] ? 'text-success' : 'text-muted-foreground'}`}>
                    {checklist[item.key] ? <Check className="size-4" /> : <X className="size-4" />} {item.label}
                  </span>
                ))}
              </div>
              {order.accessories ? <p className="mt-3 text-sm"><span className="text-muted-foreground">Accesorios: </span>{order.accessories}</p> : null}
              {typeof checklist.codigo === 'string' ? <p className="mt-1 text-sm"><span className="text-muted-foreground">Código: </span><span className="font-mono">{checklist.codigo}</span></p> : null}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {!order.is_warranty || amount ? (
            <Card>
              <CardHeader><CardTitle>Cobro</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                {order.sale ? (
                  <div className="flex items-center justify-between rounded-sm bg-secondary/50 p-3">
                    <span>Venta VTA-{String(order.sale.sale_number).padStart(8, '0')} · {ars(order.sale.total)}</span>
                    <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/dashboard/sales/${order.sale.id}`} />}>Ver</Button>
                  </div>
                ) : canCharge && order.status !== 'CANCELLED' ? (
                  <>
                    <p className="text-muted-foreground">Genera la venta por {ars(amount)} para registrar el pago y emitir el comprobante.</p>
                    <Field label="Depósito / sucursal">
                      <select className={selectClass} value={chargeWarehouse || order.warehouse?.id || ''} onChange={(e) => setChargeWarehouse(e.target.value)}>
                        <option value="">Automático</option>
                        {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.branch.name} · {warehouse.name}</option>)}
                      </select>
                    </Field>
                    <Button variant="lime" className="w-full" disabled={saving || !amount} onClick={charge}>
                      {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Receipt className="size-4" />} Cobrar {ars(amount)}
                    </Button>
                    {!amount ? <p className="text-xs text-warning">Cargá el presupuesto o el importe final para poder cobrar.</p> : null}
                  </>
                ) : <p className="text-muted-foreground">Sin cobro registrado.</p>}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader><CardTitle>Seguimiento</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {canManage && !closed ? (
                <form onSubmit={addNote} className="space-y-2">
                  <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Agregar nota…" />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <input type="checkbox" checked={noteVisible} onChange={(e) => setNoteVisible(e.target.checked)} />
                      Visible para el cliente en el seguimiento
                    </label>
                    <Button type="submit" size="sm" variant="outline" disabled={saving || !note.trim()}>Agregar</Button>
                  </div>
                </form>
              ) : null}
              <ol className="space-y-3 border-l border-border pl-4">
                {order.repair_order_event.map((event) => (
                  <li key={event.id} className="relative text-sm">
                    <span className={`absolute -left-[21px] top-1.5 size-2 rounded-full ${event.status ? 'bg-primary' : 'bg-muted-foreground'}`} />
                    {event.status ? <p className="font-medium">{REPAIR_STATUS_LABELS[event.status]}</p> : null}
                    {event.note ? <p className={event.status ? 'text-muted-foreground' : ''}>{event.note}</p> : null}
                    <p className="text-xs text-muted-foreground">
                      {formatDate(event.created_at, true)} · {event.visible_to_customer ? 'visible para el cliente' : 'interna'}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      <PrintSheet>
        <div className="flex items-start justify-between border-b border-gray-300 pb-4">
          <div>
            <p className="text-lg font-semibold">{shop?.name ?? 'Servicio técnico'}</p>
            {shop?.tax_id ? <p className="text-gray-600">CUIT {shop.tax_id}</p> : null}
            {shop?.phone ? <p className="text-gray-600">{shop.phone}</p> : null}
            {order.branch ? <p className="text-gray-600">{order.branch.name}</p> : null}
          </div>
          <div className="text-right">
            <p className="text-base font-semibold">Orden de servicio {orderNumber(order.order_number)}</p>
            <p className="text-gray-600">Ingreso: {formatDate(order.received_at, true)}</p>
            {order.promised_at ? <p className="text-gray-600">Fecha estimada: {formatDate(order.promised_at)}</p> : null}
          </div>
        </div>
        <table className="mt-4 w-full text-left">
          <tbody>
            {[
              ['Cliente', `${order.customer_name}${order.customer_phone ? ` · ${order.customer_phone}` : ''}`],
              ['Equipo', `${order.device_model}${order.device_color ? ` · ${order.device_color}` : ''}`],
              ['IMEI / serie', order.imei ?? '—'],
              ['Falla reportada', order.reported_issue],
              ['Accesorios entregados', order.accessories ?? 'Ninguno'],
              ['Presupuesto', order.is_warranty ? 'Garantía (sin cargo)' : amount ? ars(amount) : 'A confirmar tras el diagnóstico'],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-gray-200">
                <th className="w-1/3 py-1.5 font-medium text-gray-600">{label}</th>
                <td className="py-1.5">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 font-medium">Estado del equipo al ingresar</p>
        <div className="mt-1 grid grid-cols-3 gap-1 text-xs">
          {INTAKE_CHECKLIST.map((item) => (
            <span key={item.key}>{checklist[item.key] ? '☑' : '☐'} {item.label}</span>
          ))}
        </div>
        <div className="mt-4 rounded border border-gray-300 p-3 text-xs">
          <p>Seguí el estado de tu reparación online:</p>
          <p className="font-mono font-semibold">{trackingUrl(order.tracking_token)}</p>
        </div>
        <div className="mt-4 space-y-1 text-[11px] text-gray-600">
          <p>El presupuesto puede variar tras el diagnóstico; no se realizará ningún trabajo adicional sin tu aprobación. La reparación tiene {order.warranty_days} días de garantía sobre el trabajo realizado.</p>
          <p>Los equipos no retirados dentro de los 90 días de avisado se considerarán abandonados conforme a la normativa vigente. No nos responsabilizamos por la información almacenada: hacé una copia de seguridad.</p>
        </div>
        <div className="mt-12 grid grid-cols-2 gap-10 text-center text-xs text-gray-600">
          <p className="border-t border-gray-400 pt-2">Firma del técnico</p>
          <p className="border-t border-gray-400 pt-2">Firma del cliente</p>
        </div>
      </PrintSheet>
    </PageContainer>
  );
}

export default function RepairDetailPageWrapper() {
  return (
    <Suspense fallback={<LoadingState label="Cargando" />}>
      <RepairDetailPage />
    </Suspense>
  );
}

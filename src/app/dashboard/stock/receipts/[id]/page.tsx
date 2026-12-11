'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ArrowLeft, Camera, CheckCircle2, PackagePlus } from 'lucide-react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuthSession } from '@/hooks/use-auth-session';
import { formatMoney, formatQuantity } from '@/lib/format';
import { canSeeCosts, hasPermission } from '@/lib/permissions';
import { ApiError } from '@/services/api';
import { stockReceiptsService, type StockReceipt } from '@/services/inventory/stock-receipts.service';

const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' });

export default function StockReceiptPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando ingreso" />}>
      <StockReceiptDetail />
    </Suspense>
  );
}

function StockReceiptDetail() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const [receipt, setReceipt] = useState<StockReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoMessage, setPhotoMessage] = useState<string | null>(
    searchParams.get('photo') === 'failed' ? 'El ingreso se guardó, pero la foto no se pudo subir. Probá de nuevo.' : null,
  );

  useEffect(() => {
    let active = true;
    stockReceiptsService
      .get(id)
      .then((row) => active && setReceipt(row))
      .catch((reason: unknown) => active && setError(messageOf(reason, 'No se pudo cargar el ingreso.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  const ownerView = canSeeCosts(user);
  const canVoid = hasPermission(user, 'stock.adjust');
  const canUpload = hasPermission(user, 'stock.receive') || hasPermission(user, 'stock.adjust');

  async function voidReceipt() {
    if (reason.trim().length < 3) return setError('Contá brevemente por qué lo anulás.');
    setBusy(true);
    setError(null);
    try {
      setReceipt(await stockReceiptsService.void(id, reason.trim()));
      setVoiding(false);
    } catch (reason) {
      setError(messageOf(reason, 'No se pudo anular el ingreso.'));
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setPhotoMessage(null);
    try {
      await stockReceiptsService.uploadAttachment(id, file);
      setReceipt(await stockReceiptsService.get(id));
      setPhotoMessage('Foto guardada.');
    } catch (reason) {
      setPhotoMessage(messageOf(reason, 'No se pudo subir la foto.'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState label="Cargando ingreso" />;
  if (!receipt) {
    return (
      <main className="mx-auto w-full max-w-5xl p-5 sm:p-8">
        <ErrorState title="Ingreso no encontrado" description={error ?? 'Puede que lo hayan borrado o que el link esté mal.'} />
      </main>
    );
  }

  const voided = receipt.status === 'VOIDED';
  const person = (value: StockReceipt['creator']) => (value ? `${value.first_name} ${value.last_name}`.trim() : '—');
  const whatsapp = receipt.supplier?.phone?.replace(/\D/g, '');

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/dashboard/stock/receipts"
            className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> Ingresos
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Ingreso {receipt.code}</h1>
            {voided ? <Badge variant="danger">Anulado</Badge> : <Badge variant="success">Vigente</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{dateFormat.format(new Date(receipt.created_at))}</p>
        </div>
        {canUpload ? (
          <Link href="/dashboard/stock/receipts/new" className={buttonVariants({ variant: 'outline' })}>
            <PackagePlus className="size-4" /> Otro ingreso
          </Link>
        ) : null}
      </div>

      {searchParams.get('created') === '1' && !voided ? (
        <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success-bg p-3 text-sm text-success">
          <CheckCircle2 className="size-4 shrink-0" /> Listo, la mercadería ya está en el stock.
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">{error}</div>
      ) : null}

      <Card>
        <CardContent className="grid gap-4 pt-5 text-sm sm:grid-cols-3">
          <Info label="Proveedor">
            {receipt.supplier ? (
              <>
                {receipt.supplier.name}
                {whatsapp ? (
                  <a
                    className="ml-2 text-xs text-primary underline-offset-2 hover:underline"
                    href={`https://wa.me/${whatsapp}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp
                  </a>
                ) : null}
              </>
            ) : (
              '—'
            )}
          </Info>
          <Info label="Remito o factura">{receipt.document_number ?? '—'}</Info>
          <Info label="Depósito">{receipt.warehouse.name}</Info>
          <Info label="Cargó">{person(receipt.creator)}</Info>
          <Info label="Foto del remito">
            {receipt.has_attachment ? (
              receipt.attachment_url ? (
                <a className="text-primary underline-offset-2 hover:underline" href={receipt.attachment_url} target="_blank" rel="noreferrer">
                  Ver foto
                </a>
              ) : (
                'Cargada (la ve el dueño)'
              )
            ) : canUpload && !voided ? (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-primary">
                <Camera className="size-4" /> {busy ? 'Subiendo…' : 'Agregar foto'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="sr-only"
                  disabled={busy}
                  onChange={(event) => void uploadPhoto(event.target.files?.[0])}
                />
              </label>
            ) : (
              '—'
            )}
            {photoMessage ? <p className="mt-1 text-xs text-muted-foreground">{photoMessage}</p> : null}
          </Info>
          {ownerView ? (
            <Info label="Total del remito">{Number(receipt.total_cost ?? 0) > 0 ? formatMoney(receipt.total_cost) : 'Sin costos cargados'}</Info>
          ) : null}
          {receipt.notes ? (
            <div className="sm:col-span-3">
              <Info label="Notas">{receipt.notes}</Info>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Productos ({receipt.items.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                {ownerView ? <TableHead className="text-right">Costo unitario</TableHead> : null}
                {ownerView ? <TableHead className="text-right">Subtotal</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {receipt.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <p className="font-medium">
                      {item.product_name}
                      {item.product_variant ? ` · ${item.product_variant.label}` : ''}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.product.code}
                      {item.product.barcode ? ` · ${item.product.barcode}` : ''}
                    </p>
                  </TableCell>
                  <TableCell className="text-right">{formatQuantity(item.quantity, item.product.unit)}</TableCell>
                  {ownerView ? (
                    <TableCell className="text-right">{item.unit_cost ? formatMoney(item.unit_cost) : '—'}</TableCell>
                  ) : null}
                  {ownerView ? (
                    <TableCell className="text-right">
                      {item.unit_cost ? formatMoney(Number(item.unit_cost) * Number(item.quantity)) : '—'}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {voided ? (
        <div className="rounded-xl border border-border p-4 text-sm">
          <p className="font-medium">Anulado el {receipt.voided_at ? dateFormat.format(new Date(receipt.voided_at)) : '—'} por {person(receipt.voider)}</p>
          {receipt.void_reason ? <p className="mt-1 text-muted-foreground">Motivo: {receipt.void_reason}</p> : null}
          <p className="mt-1 text-muted-foreground">Las unidades se descontaron del stock. El costo de los productos no se modificó.</p>
        </div>
      ) : canVoid ? (
        <div className="rounded-xl border border-border p-4">
          {voiding ? (
            <div className="space-y-3">
              <p className="text-sm">
                Anular descuenta del stock todo lo que entró con este ingreso. Si ya se vendió parte, no se va a poder anular.
              </p>
              <Input
                autoFocus
                value={reason}
                maxLength={500}
                placeholder="Motivo (ej: remito cargado dos veces)"
                onChange={(event) => setReason(event.target.value)}
              />
              <div className="flex gap-2">
                <Button variant="destructive" disabled={busy} onClick={() => void voidReceipt()}>
                  {busy ? 'Anulando…' : 'Confirmar anulación'}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setVoiding(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">¿Se cargó mal? Podés anularlo y volver a cargarlo.</p>
              <Button variant="outline" onClick={() => setVoiding(true)}>
                Anular ingreso
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </main>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function messageOf(reason: unknown, fallback: string) {
  if (reason instanceof ApiError || reason instanceof Error) return reason.message;
  return fallback;
}

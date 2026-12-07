'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, ExternalLink, MessageCircle, Printer, ShieldCheck, Wrench } from 'lucide-react';

import { WarrantyPrint, printWarrantySheet, warrantyImage, type CertificateData } from '@/components/apple/warranty-certificate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  WARRANTY_STATE_LABELS,
  WARRANTY_STATE_VARIANT,
  formatDate,
  warrantyNumber,
  warrantyUrl,
  warrantyWhatsappText,
  whatsappLink,
} from '@/lib/apple';
import { warrantiesService, type Warranty } from '@/services/apple/apple.service';
import { companiesService } from '@/services/company/companies.service';

type Shop = { name: string; legal_name: string | null; tax_id: string; phone: string | null; email: string | null };

export function toCertificate(warranty: Warranty, shop: Shop | null): CertificateData {
  return {
    number: warranty.warranty_number,
    customerName: warranty.customer_name,
    customerDocument: warranty.customer_document,
    customerPhone: warranty.customer_phone,
    device: warranty.device_description,
    imageUrl: warrantyImage(warranty.device),
    imei: warranty.imei,
    serialNumber: warranty.serial_number,
    condition: warranty.condition,
    grade: warranty.grade,
    batteryHealth: warranty.battery_health,
    days: warranty.days,
    startsAt: warranty.starts_at,
    endsAt: warranty.ends_at,
    terms: warranty.terms ?? '',
    saleNumber: String(warranty.sale.sale_number),
    token: warranty.public_token,
    voided: warranty.status === 'VOID',
    shop: {
      name: shop?.legal_name || shop?.name || 'Comercio',
      taxId: shop?.tax_id,
      phone: shop?.phone,
      email: shop?.email,
    },
  };
}

/**
 * Warranties issued automatically for a sale (or a device): print them all,
 * send each one by WhatsApp or copy its public link.
 */
export function WarrantyPanel({
  saleId,
  deviceId,
  autoPrint = false,
  title = 'Garantías',
}: {
  saleId?: string;
  deviceId?: string;
  autoPrint?: boolean;
  title?: string;
}) {
  const [warranties, setWarranties] = useState<Warranty[] | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const printed = useRef(false);

  const load = useCallback(async () => {
    try {
      const [result, company] = await Promise.all([
        warrantiesService.list({ saleId, deviceId }),
        companiesService.getCurrent().catch(() => null),
      ]);
      setWarranties(result.warranties);
      setShop(company);
    } catch {
      setWarranties([]);
    }
  }, [saleId, deviceId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const printable = (warranties ?? []).filter((warranty) => warranty.status === 'ACTIVE');

  // Right after a sale from the POS: open the print dialog by itself.
  useEffect(() => {
    if (!autoPrint || printed.current || !printable.length || !shop) return;
    printed.current = true;
    const timer = window.setTimeout(printWarrantySheet, 400);
    return () => window.clearTimeout(timer);
  }, [autoPrint, printable.length, shop]);

  if (!warranties?.length) return null;

  async function copy(warranty: Warranty) {
    await navigator.clipboard.writeText(warrantyUrl(warranty.public_token));
    setCopied(warranty.id);
    window.setTimeout(() => setCopied(null), 2000);
  }

  const shopName = shop?.name ?? 'nuestro local';

  return (
    <section className="rounded-sm border border-success/30 bg-card print:hidden">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-success" />
          <div>
            <h2 className="font-medium">{title}</h2>
            <p className="text-xs text-muted-foreground">Generadas automáticamente al confirmar la venta.</p>
          </div>
        </div>
        {printable.length ? (
          <Button variant="lime" onClick={printWarrantySheet}>
            <Printer className="size-4" /> Imprimir {printable.length > 1 ? `las ${printable.length} garantías` : 'garantía'}
          </Button>
        ) : null}
      </div>
      <ul className="divide-y divide-border">
        {warranties.map((warranty) => {
          const wa = whatsappLink(warranty.customer_phone, warrantyWhatsappText(warranty, shopName));
          return (
            <li key={warranty.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold">{warrantyNumber(warranty.warranty_number)}</span>
                  <Badge variant={WARRANTY_STATE_VARIANT[warranty.state]}>
                    {WARRANTY_STATE_LABELS[warranty.state]}
                    {warranty.state === 'ACTIVE' ? ` · ${warranty.days_left} días` : ''}
                  </Badge>
                </div>
                <p className="mt-0.5 text-sm">{warranty.device_description}</p>
                <p className="text-xs text-muted-foreground">
                  {warranty.imei ? `IMEI ${warranty.imei}` : `S/N ${warranty.serial_number ?? '—'}`} · {warranty.customer_name} · {warranty.days} días, hasta {formatDate(warranty.ends_at)}
                </p>
                {warranty.status === 'VOID' && warranty.void_reason ? <p className="text-xs text-destructive">{warranty.void_reason}</p> : null}
              </div>
              {warranty.status === 'ACTIVE' ? (
                <div className="flex flex-wrap gap-2">
                  {wa ? (
                    <Button size="sm" variant="outline" nativeButton={false} render={<a href={wa} target="_blank" rel="noreferrer" />}>
                      <MessageCircle className="size-4" /> WhatsApp
                    </Button>
                  ) : null}
                  <Button size="sm" variant="outline" onClick={() => void copy(warranty)}>
                    {copied === warranty.id ? <Check className="size-4" /> : <Copy className="size-4" />}
                    {copied === warranty.id ? 'Copiado' : 'Copiar link'}
                  </Button>
                  <Button size="sm" variant="ghost" nativeButton={false} render={<a href={`/g/${warranty.public_token}`} target="_blank" rel="noreferrer" />} aria-label="Ver certificado online">
                    <ExternalLink className="size-4" />
                  </Button>
                  {warranty.state === 'ACTIVE' ? (
                    <Button size="sm" variant="ghost" nativeButton={false} render={<Link href={`/dashboard/apple/repairs/new?device=${warranty.device_id}&warranty=1`} />}>
                      <Wrench className="size-4" /> Reclamo
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!warranties.some((warranty) => warranty.customer_phone) ? (
        <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
          Para mandarla por WhatsApp con un clic, vendé con un cliente que tenga teléfono cargado. Mientras tanto podés copiar el link.
        </p>
      ) : null}
      <WarrantyPrint certificates={printable.map((warranty) => toCertificate(warranty, shop))} />
    </section>
  );
}

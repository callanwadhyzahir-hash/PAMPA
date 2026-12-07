'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CircleAlert, LoaderCircle, MessageCircle, Printer, ShieldCheck, ShieldX } from 'lucide-react';

import { WarrantyPrint, WarrantySheet, printWarrantySheet, warrantyImage, type CertificateData } from '@/components/apple/warranty-certificate';
import { formatDate, warrantyNumber, whatsappLink } from '@/lib/apple';
import { warrantiesService, type PublicWarranty } from '@/services/apple/apple.service';

function toCertificate(warranty: PublicWarranty, token: string): CertificateData {
  return {
    number: warranty.number,
    customerName: warranty.customerName,
    device: warranty.device,
    imageUrl: warrantyImage(warranty.deviceImage),
    imei: warranty.imei,
    serialNumber: warranty.serialNumber,
    condition: warranty.condition,
    grade: warranty.grade,
    batteryHealth: warranty.batteryHealth,
    days: warranty.days,
    startsAt: warranty.startsAt,
    endsAt: warranty.endsAt,
    terms: warranty.terms,
    saleNumber: warranty.saleNumber,
    token,
    voided: warranty.state === 'VOID',
    shop: { name: warranty.shop.name, taxId: warranty.shop.taxId, phone: warranty.shop.phone, email: warranty.shop.email },
  };
}

/** Public warranty certificate: the link the shop sends to its customer. */
export default function PublicWarrantyPage() {
  const params = useParams<{ token: string }>();
  const [warranty, setWarranty] = useState<PublicWarranty | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    warrantiesService.publicCertificate(params.token).then(setWarranty).catch(() => setError(true));
  }, [params.token]);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-50 p-6 text-center text-neutral-700">
        <div>
          <ShieldX className="mx-auto size-8 text-neutral-400" />
          <p className="mt-3 font-medium">No encontramos esta garantía.</p>
          <p className="text-sm text-neutral-500">Revisá el link o consultá en el local donde compraste el equipo.</p>
        </div>
      </main>
    );
  }
  if (!warranty) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-50">
        <LoaderCircle className="size-6 animate-spin text-neutral-400" />
      </main>
    );
  }

  const certificate = toCertificate(warranty, params.token);
  const claim = whatsappLink(
    warranty.shop.phone,
    `Hola! Quiero consultar por la garantía ${warrantyNumber(warranty.number)} de mi ${warranty.device}${warranty.imei ? ` (IMEI ${warranty.imei})` : ''}.`,
  );
  const banner = {
    ACTIVE: { icon: ShieldCheck, className: 'bg-emerald-50 text-emerald-800 ring-emerald-200', title: 'Garantía vigente', text: `Te quedan ${warranty.daysLeft} días · vence el ${formatDate(warranty.endsAt)}` },
    EXPIRED: { icon: CircleAlert, className: 'bg-neutral-100 text-neutral-700 ring-neutral-200', title: 'Garantía vencida', text: `Venció el ${formatDate(warranty.endsAt)}` },
    VOID: { icon: ShieldX, className: 'bg-red-50 text-red-700 ring-red-200', title: 'Garantía anulada', text: 'La venta asociada fue anulada.' },
  }[warranty.state];
  const Icon = banner.icon;

  return (
    <main className="min-h-screen bg-neutral-100 px-4 py-8 text-neutral-900">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className={`flex items-center gap-3 rounded-2xl p-4 ring-1 ${banner.className}`}>
          <Icon className="size-7 shrink-0" />
          <div>
            <p className="font-semibold">{banner.title}</p>
            <p className="text-sm">{banner.text}</p>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl shadow-sm ring-1 ring-neutral-200">
          <WarrantySheet data={certificate} />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={printWarrantySheet}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-neutral-900 px-4 py-3 font-medium text-white hover:bg-neutral-800"
          >
            <Printer className="size-5" /> Imprimir o guardar PDF
          </button>
          {claim && warranty.state === 'ACTIVE' ? (
            <a
              href={claim}
              target="_blank"
              rel="noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 font-medium text-white hover:bg-emerald-700"
            >
              <MessageCircle className="size-5" /> Consultar a {warranty.shop.name}
            </a>
          ) : null}
        </div>
        <p className="text-center text-xs text-neutral-400">Certificado emitido con PAMPA</p>
      </div>
      <WarrantyPrint certificates={[certificate]} />
    </main>
  );
}

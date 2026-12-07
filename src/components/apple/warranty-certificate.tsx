'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { CONDITION_LABELS, formatDate, warrantyNumber, warrantyUrl } from '@/lib/apple';
import { catalogImageFor } from '@/lib/apple-catalog';
import type { DeviceCondition, WarrantyDeviceImage } from '@/services/apple/apple.service';

export interface CertificateData {
  number: string;
  customerName: string;
  customerDocument?: string | null;
  customerPhone?: string | null;
  device: string;
  /** Seller photo of the unit or official model image; null = no picture. */
  imageUrl?: string | null;
  imei: string | null;
  serialNumber: string | null;
  condition: DeviceCondition;
  grade: string | null;
  batteryHealth: number | null;
  days: number;
  startsAt: string;
  endsAt: string;
  terms: string;
  saleNumber: string;
  token?: string;
  voided?: boolean;
  shop: { name: string; taxId?: string | null; phone?: string | null; email?: string | null };
}

/** Seller photo of the sold unit first, then the official model/color image. */
export function warrantyImage(device: WarrantyDeviceImage | null | undefined): string | null {
  if (!device) return null;
  return device.photo_url ?? catalogImageFor(device.model, device.color);
}

/** One A4 certificate. Static colors only, so it prints the same from dark mode. */
export function WarrantySheet({ data }: { data: CertificateData }) {
  const rows: Array<[string, string]> = [
    ['Equipo', data.device],
    ['Condición', `${CONDITION_LABELS[data.condition] ?? data.condition}${data.grade ? ` · grado ${data.grade}` : ''}`],
    [data.imei ? 'IMEI' : 'N.º de serie', data.imei ?? data.serialNumber ?? '—'],
    ...(data.imei && data.serialNumber ? [['N.º de serie', data.serialNumber] as [string, string]] : []),
    ['Batería al momento de la venta', data.batteryHealth !== null ? `${data.batteryHealth}%` : '—'],
  ];
  return (
    <article className="warranty-sheet relative bg-white p-8 text-[13px] leading-relaxed text-gray-900">
      {data.voided ? (
        <div className="mb-4 rounded border-2 border-red-500 p-2 text-center font-bold uppercase tracking-wide text-red-600">
          Garantía anulada
        </div>
      ) : null}
      <header className="flex items-start justify-between gap-6 border-b-2 border-gray-900 pb-4">
        <div>
          <p className="text-lg font-bold">{data.shop.name}</p>
          {data.shop.taxId ? <p className="text-gray-600">CUIT {data.shop.taxId}</p> : null}
          {data.shop.phone ? <p className="text-gray-600">Tel. / WhatsApp {data.shop.phone}</p> : null}
          {data.shop.email ? <p className="text-gray-600">{data.shop.email}</p> : null}
        </div>
        <div className="text-right">
          <p className="text-xl font-bold uppercase tracking-wide">Certificado de garantía</p>
          <p className="font-mono text-base font-semibold">{warrantyNumber(data.number)}</p>
          <p className="text-gray-600">Venta VTA-{data.saleNumber.padStart(8, '0')} · {formatDate(data.startsAt)}</p>
        </div>
      </header>

      <section className="mt-5 grid grid-cols-2 gap-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Cliente</p>
          <p className="mt-1 font-medium">{data.customerName}</p>
          {data.customerDocument ? <p className="text-gray-600">DNI / CUIT {data.customerDocument}</p> : null}
          {data.customerPhone ? <p className="text-gray-600">{data.customerPhone}</p> : null}
        </div>
        <div className="rounded border border-gray-900 p-3 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Cobertura</p>
          <p className="text-2xl font-bold">{data.days} días</p>
          <p>
            Del {formatDate(data.startsAt)} al <strong>{formatDate(data.endsAt)}</strong>
          </p>
        </div>
      </section>

      <div className="mt-5 flex items-start gap-5">
      <table className="w-full flex-1 border-collapse text-left">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-gray-200">
              <th className="w-1/3 py-1.5 pr-3 font-medium text-gray-600">{label}</th>
              <td className={`py-1.5 ${label === 'IMEI' || label === 'N.º de serie' ? 'font-mono' : ''}`}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.imageUrl} alt={data.device} className="h-40 w-32 shrink-0 rounded border border-gray-200 bg-white object-contain p-1" />
      ) : null}
      </div>

      <section className="mt-5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Condiciones de la garantía</p>
        <p className="mt-1 whitespace-pre-line text-[12px] text-gray-700">{data.terms}</p>
      </section>

      {data.token ? (
        <p className="mt-5 rounded border border-gray-300 p-2 text-center text-[12px]">
          Consultá esta garantía online: <span className="font-mono font-semibold">{warrantyUrl(data.token)}</span>
        </p>
      ) : null}

      <footer className="mt-12 grid grid-cols-2 gap-10 text-center text-[11px] text-gray-600">
        <p className="border-t border-gray-400 pt-2">Firma y sello del vendedor</p>
        <p className="border-t border-gray-400 pt-2">Firma del cliente · Aclaración</p>
      </footer>
    </article>
  );
}

/**
 * Hidden container with the certificates to print, portaled onto <body>.
 * Call printWarrantySheet() to print only these (see #warranty-print in globals.css).
 */
export function WarrantyPrint({ certificates }: { certificates: CertificateData[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(timer);
  }, []);
  if (!mounted || !certificates.length) return null;
  return createPortal(
    <div id="warranty-print">
      {certificates.map((certificate) => (
        <WarrantySheet key={certificate.number} data={certificate} />
      ))}
    </div>,
    document.body,
  );
}

export function printWarrantySheet() {
  document.body.classList.add('printing-warranty');
  const cleanup = () => {
    document.body.classList.remove('printing-warranty');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  // Some browsers return from print() before afterprint: clean up anyway.
  window.setTimeout(cleanup, 1000);
}

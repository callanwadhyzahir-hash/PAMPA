'use client';

import Link from 'next/link';
import { BatteryMedium, Smartphone } from 'lucide-react';

import { catalogImageFor } from '@/lib/apple-catalog';
import { formatMoney } from '@/lib/format';
import type { StorefrontDevice } from '@/services/storefront/storefront.service';

/** Seller photo first, then the official model/color image. */
export function deviceListingImage(device: Pick<StorefrontDevice, 'photos' | 'model' | 'color'>): string | null {
  return device.photos[0] ?? catalogImageFor(device.model, device.color);
}

export function usdReference(value: string | null) {
  if (!value) return null;
  return `U$S ${Number(value).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
}

export function DeviceCard({ slug, device }: { slug: string; device: StorefrontDevice }) {
  const href = `/c/${slug}/equipo/${encodeURIComponent(device.id)}`;
  const image = deviceListingImage(device);
  const isNew = device.condition === 'NEW_SEALED' || device.condition === 'NEW_OPEN';

  return (
    <Link href={href} aria-label={device.title} className="apple-card group flex flex-col overflow-hidden">
      <div className="relative flex aspect-square items-center justify-center p-6">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={device.title}
            loading="lazy"
            className={`size-full ${device.photos.length ? 'rounded-xl object-cover' : 'object-contain'}`}
          />
        ) : (
          <Smartphone className="size-12 text-muted-foreground" strokeWidth={1} aria-hidden="true" />
        )}
        {device.availability === 'LOW_STOCK' && device.kind === 'GROUP' ? (
          <span className="absolute top-3 left-3 text-[11px] font-semibold text-warning">Últimas unidades</span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 px-4 pb-5 sm:px-5">
        <p className={`text-[11px] font-semibold uppercase ${isNew ? 'text-[#b64400]' : 'text-muted-foreground'}`}>
          {device.conditionLabel}
          {device.grade ? ` · grado ${device.grade}` : ''}
        </p>
        <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold tracking-tight sm:text-[17px]">{device.title}</h3>
        {device.batteryHealth !== null ? (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <BatteryMedium className="size-3.5" aria-hidden="true" /> Batería {device.batteryHealth}%
          </p>
        ) : null}
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold tabular-nums sm:text-[15px]">
              {device.priceArs ? formatMoney(device.priceArs) : <span className="font-normal text-muted-foreground">Consultar precio</span>}
            </p>
            {device.priceUsd ? <p className="text-[11px] text-muted-foreground">{usdReference(device.priceUsd)}</p> : null}
          </div>
          <span className="hidden shrink-0 rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground sm:inline">
            Comprar
          </span>
        </div>
      </div>
    </Link>
  );
}

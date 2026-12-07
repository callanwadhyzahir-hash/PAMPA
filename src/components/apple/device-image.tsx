'use client';

import { useState } from 'react';
import { Smartphone } from 'lucide-react';

import { catalogImageFor } from '@/lib/apple-catalog';
import { cn } from '@/lib/utils';
import type { DevicePhoto } from '@/services/apple/apple.service';

type DeviceImageSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<DeviceImageSize, string> = {
  xs: 'size-8',
  sm: 'size-12',
  md: 'size-20',
  lg: 'size-32',
  xl: 'size-56',
};

/**
 * Resolves the image to show for a unit: the seller's own photo first, then
 * the official catalog image of the model/color, else null (placeholder).
 */
export function deviceImageSrc(device: { model: string; color?: string | null; photos?: DevicePhoto[] | null }): string | null {
  return device.photos?.[0]?.url ?? catalogImageFor(device.model, device.color);
}

export function DeviceImage({
  device,
  src,
  size = 'sm',
  className,
}: {
  device?: { model: string; color?: string | null; photos?: DevicePhoto[] | null };
  /** Explicit image, overrides `device` resolution. */
  src?: string | null;
  size?: DeviceImageSize;
  className?: string;
}) {
  const resolved = src !== undefined ? src : device ? deviceImageSrc(device) : null;
  const [failed, setFailed] = useState<string | null>(null);
  const show = resolved && failed !== resolved;

  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-white', SIZE_CLASSES[size], className)}>
      {show ? (
        // Plain <img>: catalog images are static portrait files and seller
        // photos come from /media; object-contain keeps the whole phone visible.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={resolved} alt={device?.model ?? ''} loading="lazy" className="size-full object-contain p-0.5" onError={() => setFailed(resolved)} />
      ) : (
        <Smartphone className="size-1/2 text-muted-foreground" aria-hidden />
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Smartphone } from 'lucide-react';

import { deviceImageFor } from '@/lib/device-images';
import { cn } from '@/lib/utils';

/** Device picture with a phone icon when the model has none. */
export function DeviceThumb({
  brand,
  model,
  color,
  className,
}: {
  brand?: string | null;
  model?: string | null;
  color?: string | null;
  className?: string;
}) {
  const src = deviceImageFor(brand, model, color);
  const [failed, setFailed] = useState<string | null>(null);
  const box = cn('flex shrink-0 items-center justify-center overflow-hidden rounded-sm bg-white', className);

  if (!src || failed === src) {
    return (
      <span className={cn(box, 'bg-secondary text-muted-foreground')} aria-hidden="true">
        <Smartphone className="size-1/2" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    <span className={box}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small static catalog picture */}
      <img
        src={src}
        alt={[brand, model].filter(Boolean).join(' ')}
        loading="lazy"
        className="size-full object-contain"
        onError={() => setFailed(src)}
      />
    </span>
  );
}

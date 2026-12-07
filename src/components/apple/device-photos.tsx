'use client';

import { useRef, useState } from 'react';
import { Camera, LoaderCircle, X } from 'lucide-react';

import { Notice, errorMessage } from '@/components/apple/fields';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { catalogImageFor } from '@/lib/apple-catalog';
import { devicesService, type DevicePhoto } from '@/services/apple/apple.service';

const MAX_PHOTOS = 6;

/**
 * Real photos of this unit. The first one becomes the image of the device
 * everywhere (lists, POS, warranty); with none, the official catalog image
 * of the model/color is used.
 */
export function DevicePhotosPanel({
  device,
  canManage,
  onChange,
}: {
  device: { id: string; model: string; color: string | null; photos: DevicePhoto[] };
  canManage: boolean;
  onChange: (photos: DevicePhoto[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const catalogSrc = catalogImageFor(device.model, device.color);
  const photos = device.photos ?? [];

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      let latest = photos;
      for (const file of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
        latest = (await devicesService.uploadPhoto(device.id, file)).photos;
        onChange(latest);
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove(photoId: string) {
    if (!window.confirm('¿Eliminar esta foto?')) return;
    setBusy(true);
    setError(null);
    try {
      onChange((await devicesService.removePhoto(device.id, photoId)).photos);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>Fotos</CardTitle>
        {canManage && photos.length < MAX_PHOTOS ? (
          <>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple capture="environment" className="hidden" onChange={(e) => void upload(e.target.files)} />
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />} Agregar fotos
            </Button>
          </>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? <Notice>{error}</Notice> : null}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {photos.map((photo, index) => (
            <div key={photo.id} className="group relative aspect-square overflow-hidden rounded-sm border border-border bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt={`Foto ${index + 1}`} className="size-full object-cover" />
              {index === 0 ? <span className="absolute left-1 top-1 rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] text-white">Principal</span> : null}
              {canManage ? (
                <button type="button" aria-label="Eliminar foto" disabled={busy} onClick={() => void remove(photo.id)} className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                  <X className="size-3" />
                </button>
              ) : null}
            </div>
          ))}
          {!photos.length && catalogSrc ? (
            <div className="relative aspect-square overflow-hidden rounded-sm border border-dashed border-border bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={catalogSrc} alt={device.model} className="size-full object-contain p-1" />
            </div>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {photos.length
            ? 'La primera foto es la que se muestra en listados, ventas y garantías.'
            : catalogSrc
              ? 'Se muestra la foto oficial del modelo. Para usados conviene subir fotos reales del equipo: generan más confianza.'
              : 'Subí fotos reales del equipo (hasta 6).'}
        </p>
      </CardContent>
    </Card>
  );
}

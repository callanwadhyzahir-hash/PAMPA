'use client';

import { useRef, useState } from 'react';
import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react';

import { Notice, errorMessage } from '@/components/apple/fields';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { companiesService } from '@/services/company/companies.service';
import type { Company } from '@/services/company/companies.types';

const MAX_BYTES = 5 * 1024 * 1024;

/** Business logo: printed as the shop's signature on the repair receipt. */
export function CompanyLogoCard({
  logoUrl,
  canUpdate,
  onChange,
}: {
  logoUrl: string | null;
  canUpdate: boolean;
  onChange: (company: Company) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<Company>) {
    setBusy(true);
    setError(null);
    try {
      onChange(await action());
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) return setError('La imagen supera los 5 MB.');
    void run(() => companiesService.uploadLogo(file));
  }

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>Logo del negocio</CardTitle>
        <CardDescription>
          Aparece como firma del servicio técnico en el comprobante del cliente. Ideal: PNG con fondo transparente y colores oscuros, porque se imprime sobre papel blanco.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? <Notice>{error}</Notice> : null}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-24 w-48 items-center justify-center rounded-lg border border-border bg-white p-2 text-sm text-gray-500">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Logo del negocio" className="max-h-full max-w-full object-contain" />
            ) : (
              'Sin logo'
            )}
          </div>
          {canUpdate ? (
            <div className="flex flex-wrap gap-2">
              <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Archivo del logo" onChange={(event) => upload(event.target.files?.[0])} />
              <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
                {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} {logoUrl ? 'Cambiar logo' : 'Subir logo'}
              </Button>
              {logoUrl ? (
                <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(() => companiesService.removeLogo())}>
                  <Trash2 className="size-4" /> Quitar
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

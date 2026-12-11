'use client';

import { useEffect, useState } from 'react';
import { LoaderCircle, Store } from 'lucide-react';

import { Field, Notice, errorMessage, selectClass } from '@/components/apple/fields';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { appleService } from '@/services/apple/apple.service';
import type { AppleBusinessProfile, AuthUser, BusinessVertical } from '@/types/auth';

const DEFAULT_PROFILE: AppleBusinessProfile = {
  activity: 'SALES_AND_REPAIR',
  salesChannel: 'RETAIL',
  acceptsTradeIns: true,
  priceCurrency: 'USD',
};

/** Lets an existing company change its trade and re-answer the onboarding. */
export function BusinessProfileCard({ user, canUpdate }: { user: AuthUser; canUpdate: boolean }) {
  const [vertical, setVertical] = useState<BusinessVertical>(user.company.businessVertical);
  const [profile, setProfile] = useState<AppleBusinessProfile>(user.company.businessProfile ?? DEFAULT_PROFILE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVertical(user.company.businessVertical);
      setProfile(user.company.businessProfile ?? DEFAULT_PROFILE);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [user]);

  const set = <K extends keyof AppleBusinessProfile>(key: K, value: AppleBusinessProfile[K]) => setProfile((current) => ({ ...current, [key]: value }));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await appleService.updateBusinessProfile(
        vertical === 'APPLE' || vertical === 'ANDROID' ? { businessVertical: vertical, businessProfile: profile } : { businessVertical: vertical },
      );
      // The menu and dashboard depend on the profile: reload the session.
      window.location.reload();
    } catch (reason) {
      setError(errorMessage(reason));
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2"><Store className="size-4" /> Rubro del negocio</CardTitle>
        <CardDescription>PAMPA adapta el menú, el inicio y las herramientas a tu rubro.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Rubro">
            <select className={selectClass} disabled={!canUpdate} value={vertical} onChange={(e) => setVertical(e.target.value as BusinessVertical)}>
              <option value="APPLE">iPhone / Apple (venta y servicio técnico)</option>
              <option value="ANDROID">Celulares Android (servicio técnico, equipos y accesorios)</option>
              <option value="GENERAL">Otro rubro</option>
            </select>
          </Field>
          {vertical === 'APPLE' || vertical === 'ANDROID' ? (
            <>
              {vertical === 'APPLE' ? (
              <>
              <Field label="Actividad">
                <select className={selectClass} disabled={!canUpdate} value={profile.activity} onChange={(e) => set('activity', e.target.value as AppleBusinessProfile['activity'])}>
                  <option value="SALES_AND_REPAIR">Venta y servicio técnico</option>
                  <option value="SALES">Solo venta</option>
                </select>
              </Field>
              <Field label="Canal de venta">
                <select className={selectClass} disabled={!canUpdate} value={profile.salesChannel} onChange={(e) => set('salesChannel', e.target.value as AppleBusinessProfile['salesChannel'])}>
                  <option value="RETAIL">Minorista</option>
                  <option value="RETAIL_AND_WHOLESALE">Minorista y mayorista</option>
                  <option value="WHOLESALE">Solo mayorista</option>
                </select>
              </Field>
              </>
              ) : null}
              <Field label="Plan canje">
                <select className={selectClass} disabled={!canUpdate} value={profile.acceptsTradeIns ? 'yes' : 'no'} onChange={(e) => set('acceptsTradeIns', e.target.value === 'yes')}>
                  <option value="yes">Tomo usados en parte de pago</option>
                  <option value="no">No tomo usados</option>
                </select>
              </Field>
              <Field label="Moneda de precios">
                <select className={selectClass} disabled={!canUpdate} value={profile.priceCurrency} onChange={(e) => set('priceCurrency', e.target.value as AppleBusinessProfile['priceCurrency'])}>
                  <option value="USD">Dólares</option>
                  <option value="ARS">Pesos</option>
                  <option value="BOTH">Ambas</option>
                </select>
              </Field>
            </>
          ) : null}
        </div>
        {error ? <Notice>{error}</Notice> : null}
        {canUpdate ? (
          <div className="flex justify-end">
            <Button variant="lime" disabled={saving} onClick={() => void save()}>
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : null} Guardar rubro
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

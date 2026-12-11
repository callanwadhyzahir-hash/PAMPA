'use client';

import { useEffect, useState } from 'react';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiError } from '@/services/api';
import { suppliersService, type Supplier } from '@/services/inventory/suppliers.service';

type Draft = { id: string | null; name: string; phone: string; notes: string };
const emptyDraft: Draft = { id: null, name: '', phone: '', notes: '' };

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInactive, setShowInactive] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    suppliersService
      .list({ includeInactive: showInactive })
      .then((rows) => active && setSuppliers(rows))
      .catch((reason: unknown) => active && setError(messageOf(reason, 'No se pudieron cargar los proveedores.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [showInactive, reloadKey]);

  const load = () => setReloadKey((key) => key + 1);

  async function save() {
    setError(null);
    if (draft.name.trim().length < 2) return setError('Escribí el nombre del proveedor.');
    setSaving(true);
    try {
      const input = { name: draft.name.trim(), phone: draft.phone.trim() || null, notes: draft.notes.trim() || null };
      if (draft.id) await suppliersService.update(draft.id, input);
      else await suppliersService.create(input);
      setDraft(emptyDraft);
      load();
    } catch (reason) {
      setError(messageOf(reason, 'No se pudo guardar el proveedor.'));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(supplier: Supplier) {
    setError(null);
    try {
      await suppliersService.update(supplier.id, { isActive: !supplier.is_active });
      load();
    } catch (reason) {
      setError(messageOf(reason, 'No se pudo actualizar el proveedor.'));
    }
  }

  if (loading) return <LoadingState label="Cargando proveedores" />;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-5 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Proveedores</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A quién le comprás. El WhatsApp sirve para mandarles pedidos desde PAMPA.
        </p>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>{draft.id ? 'Editar proveedor' : 'Nuevo proveedor'}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 pt-4 sm:grid-cols-[1fr_1fr_1.4fr_auto] sm:items-end">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Nombre</span>
            <Input value={draft.name} maxLength={150} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">WhatsApp o teléfono</span>
            <Input
              value={draft.phone}
              maxLength={40}
              inputMode="tel"
              placeholder="+54 9 11 5555-5555"
              onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
            />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Notas</span>
            <Input
              value={draft.notes}
              maxLength={1000}
              placeholder="Ej: entrega martes y jueves"
              onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
            />
          </label>
          <div className="flex gap-2">
            <Button disabled={saving} onClick={() => void save()}>
              {saving ? 'Guardando…' : draft.id ? 'Guardar' : 'Agregar'}
            </Button>
            {draft.id ? (
              <Button variant="ghost" onClick={() => setDraft(emptyDraft)}>
                Cancelar
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">{error}</div>
      ) : null}

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Tus proveedores</CardTitle>
          <CardDescription>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)} />
              Mostrar los dados de baja
            </label>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {suppliers.length === 0 ? (
            <ErrorState
              title="Todavía no cargaste proveedores"
              description="También podés crearlos en el momento, cuando ingresás mercadería."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Notas</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((supplier) => {
                  const digits = supplier.phone?.replace(/\D/g, '');
                  return (
                    <TableRow key={supplier.id}>
                      <TableCell className="font-medium">
                        {supplier.name} {supplier.is_active ? null : <Badge variant="warning">De baja</Badge>}
                      </TableCell>
                      <TableCell>
                        {digits ? (
                          <a className="text-primary underline-offset-2 hover:underline" href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer">
                            {supplier.phone}
                          </a>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground">{supplier.notes ?? '—'}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setDraft({
                                id: supplier.id,
                                name: supplier.name,
                                phone: supplier.phone ?? '',
                                notes: supplier.notes ?? '',
                              })
                            }
                          >
                            Editar
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => void toggleActive(supplier)}>
                            {supplier.is_active ? 'Dar de baja' : 'Reactivar'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

function messageOf(reason: unknown, fallback: string) {
  if (reason instanceof ApiError || reason instanceof Error) return reason.message;
  return fallback;
}

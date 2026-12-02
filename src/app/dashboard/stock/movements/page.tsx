'use client';

import { useEffect, useMemo, useState } from 'react';

import { ErrorState, LoadingState, ProductImage } from '@/components/pampa-ui';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError } from '@/services/api';
import {
  stockService,
  type StockMovement,
} from '@/services/inventory/stock.service';
import { formatQuantity } from '@/lib/format';
import { movementTypeLabel } from '@/lib/labels';

export default function StockMovementsPage() {
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  useEffect(() => {
    let active = true;
    stockService
      .movements()
      .then((rows) => active && setMovements(rows))
      .catch((reason: unknown) => active && setError(errorMessage(reason)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const types = useMemo(
    () => [...new Set(movements.map((movement) => movement.movement_type))].sort(),
    [movements],
  );
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('es');
    return movements.filter(
      (movement) =>
        (!typeFilter || movement.movement_type === typeFilter) &&
        (!term ||
          `${movement.product.name} ${movement.product.code} ${movement.reference_code ?? ''}`
            .toLocaleLowerCase('es')
            .includes(term)),
    );
  }, [movements, search, typeFilter]);

  if (loading) return <LoadingState label="Cargando movimientos" />;

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-5 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Movimientos</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Historial inmutable de entradas, salidas y transferencias.
        </p>
      </div>
      {error ? (
        <div className="rounded-xl border border-destructive/30 bg-red-50 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}
      <Card>
        <CardHeader className="border-b">
          <CardTitle>Historial de stock</CardTitle>
          <CardDescription>
            Últimos 200 movimientos{filtered.length !== movements.length ? ` · ${filtered.length} coinciden con el filtro` : ''}.
          </CardDescription>
          <div className="flex flex-col gap-2 pt-3 sm:flex-row">
            <Input
              placeholder="Buscar por producto, SKU o referencia"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="sm:max-w-sm"
            />
            <select
              className="h-10 rounded-sm border border-border bg-card px-3 text-sm text-foreground"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              aria-label="Tipo de movimiento"
            >
              <option value="">Todos los tipos</option>
              {types.map((type) => (
                <option key={type} value={type}>
                  {movementTypeLabel(type)}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <ErrorState
              title="No hay movimientos"
              description="Los ajustes, transferencias y ventas aparecerán aquí."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead>Depósito</TableHead>
                  <TableHead>Cantidad</TableHead>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Referencia</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((movement) => (
                  <TableRow key={movement.id}>
                    <TableCell>
                      {new Intl.DateTimeFormat('es-AR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      }).format(new Date(movement.created_at))}
                    </TableCell>
                    <TableCell>
                      <Badge variant="info">
                        {movementTypeLabel(movement.movement_type)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <ProductImage
                          src={movement.product.image_url}
                          alt={movement.product.name}
                          size="xs"
                        />
                        <div>
                          {movement.product.name}
                          <span className="block text-xs text-muted-foreground">
                            {movement.product.code}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{movement.warehouse.name}</TableCell>
                    <TableCell>
                      {formatQuantity(movement.quantity, movement.product.unit)}
                    </TableCell>
                    <TableCell>
                      {movement.user
                        ? `${movement.user.first_name} ${movement.user.last_name}`
                        : 'Sistema'}
                    </TableCell>
                    <TableCell className="text-xs">
                      {movement.reference_code ?? '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

function errorMessage(reason: unknown) {
  return reason instanceof ApiError
    ? reason.message
    : reason instanceof Error
      ? reason.message
      : 'No se pudo cargar el historial.';
}

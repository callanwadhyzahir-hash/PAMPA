'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

import { ErrorState, LoadingState } from '@/components/pampa-ui';
import { WholesaleForm } from '@/components/wholesale/wholesale-form';
import { isEditableWholesale } from '@/lib/sales/sale-balance';
import { salesService, type Sale } from '@/services/commercial/sales.service';

export default function EditWholesaleSalePage() {
  const { id } = useParams<{ id: string }>();
  const [sale, setSale] = useState<Sale | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    salesService
      .get(id)
      .then((row) => active && setSale(row))
      .catch(
        (reason: unknown) =>
          active &&
          setError(
            reason instanceof Error ? reason.message : 'No se pudo cargar.',
          ),
      );
    return () => {
      active = false;
    };
  }, [id]);

  if (error) {
    return <ErrorState title="Pedido no disponible" description={error} />;
  }
  if (!sale) return <LoadingState label="Cargando pedido" />;
  if (!isEditableWholesale(sale)) {
    return (
      <ErrorState
        title="Este pedido ya no se puede modificar"
        description="Solo se modifican ventas mayoristas que todavía no están cobradas."
      />
    );
  }
  return <WholesaleForm sale={sale} />;
}

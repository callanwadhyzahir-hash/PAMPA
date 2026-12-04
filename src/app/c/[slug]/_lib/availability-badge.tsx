import type { Availability } from '@/services/storefront/storefront.service';

const LABEL: Record<NonNullable<Availability>, string> = {
  AVAILABLE: 'En stock',
  LOW_STOCK: 'Últimas unidades',
  OUT_OF_STOCK: 'Sin stock',
};

const DOT: Record<NonNullable<Availability>, string> = {
  AVAILABLE: 'bg-success',
  LOW_STOCK: 'bg-warning',
  OUT_OF_STOCK: 'bg-muted-foreground',
};

function AvailabilityBadge({ availability }: { availability: Availability }) {
  if (!availability) return null;
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <span className={`size-2 rounded-full ${DOT[availability]}`} aria-hidden="true" />
      {LABEL[availability]}
    </span>
  );
}

export { AvailabilityBadge };

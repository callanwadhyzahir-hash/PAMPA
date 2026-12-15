'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';

export const selectClass =
  'h-9 w-full rounded-sm border border-border bg-card px-2.5 text-sm text-foreground disabled:opacity-60';

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('flex flex-col gap-1.5 text-sm', className)}>
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      {children}
      {error ? <span className="text-xs text-destructive">{error}</span> : hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = {
    error: 'border-destructive/30 bg-destructive-bg text-destructive',
    success: 'border-success/30 bg-success-bg text-success',
    info: 'border-border bg-secondary/50 text-muted-foreground',
  }[tone];
  return <div role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded-sm border px-3 py-2.5 text-sm', styles)}>{children}</div>;
}

export function Kpi({ label, value, detail, tone }: { label: string; value: string; detail?: ReactNode; tone?: 'warning' | 'success' }) {
  return (
    <div className="relative overflow-hidden rounded-sm border border-border bg-card p-4">
      <span
        className={cn(
          'absolute inset-x-0 top-0 h-1',
          tone === 'warning' ? 'bg-gradient-to-r from-[#f97316] to-[#fbbf24]' : tone === 'success' ? 'bg-gradient-to-r from-[#16a34a] to-[#34d399]' : 'bg-gradient-to-r from-[#315efb] to-[#a855f7]',
        )}
        aria-hidden
      />
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{label}</p>
      <p className={cn('mt-1.5 font-mono text-xl font-bold tracking-tight tabular-nums', tone === 'warning' && 'text-warning', tone === 'success' && 'text-success')}>{value}</p>
      {detail ? <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

/**
 * Printable document portaled onto <body>. Reuses the #sale-receipt-print
 * print rule in globals.css, so window.print() outputs only this sheet.
 */
export function PrintSheet({ children, className = 'p-8' }: { children: ReactNode; className?: string }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div id="sale-receipt-print" className={cn('hidden bg-white text-[13px] leading-relaxed text-gray-900 print:block', className)}>
      {children}
    </div>,
    document.body,
  );
}

export function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : 'No se pudo completar la operación.';
}

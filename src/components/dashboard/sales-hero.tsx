"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";

import type { UsdRate } from "@/hooks/use-usd-rate";
import { cn } from "@/lib/utils";

/** Animates a number from 0 to `target` (ease-out), restarting when it changes. */
function useCountUp(target: number, durationMs = 1100) {
  const [value, setValue] = useState(0);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(target)) {
      frame.current = requestAnimationFrame(() => setValue(target));
      return () => {
        if (frame.current) cancelAnimationFrame(frame.current);
      };
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [target, durationMs]);

  return value;
}

const whole = (value: number) =>
  new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(Math.round(value));

type SalesHeroProps = {
  /** Month sales in ARS. */
  salesMonth: number;
  /** Collected in the period, ARS. */
  collected: number;
  salesCount: number;
  usd: UsdRate | null;
};

/** Dark gradient headline card: this month's sales, in USD when a rate is known. */
function SalesHero({ salesMonth, collected, salesCount, usd }: SalesHeroProps) {
  const month = new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date());
  const inUsd = Boolean(usd);
  const headline = inUsd ? salesMonth / usd!.rate : salesMonth;
  const animated = useCountUp(headline);
  const collectedShown = inUsd ? collected / usd!.rate : collected;
  const prefix = inUsd ? "US$" : "$";

  return (
    <section
      className="hero-card relative isolate flex min-h-[220px] flex-col justify-between overflow-hidden rounded-3xl p-6 text-white shadow-[0_24px_48px_-24px_rgb(23_25_35/60%)] sm:p-7"
      aria-label={`Ventas de ${month}`}
    >
      <div className="hero-lines pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <div className="flex items-start justify-between gap-4">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">
          Ventas de {month}
        </p>
        <Link
          href="/dashboard/sales/new"
          className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20"
        >
          <Plus className="size-3.5" aria-hidden /> Nueva venta
        </Link>
      </div>

      <div className="mt-6">
        <p className="font-mono text-[44px] font-bold leading-none tracking-[-0.03em] tabular-nums sm:text-[56px]">
          <span className="mr-3 text-white/90">{prefix}</span>
          {whole(animated)}
        </p>
        {inUsd ? (
          <p className="mt-3 text-sm text-white/65">
            ≈ $ {whole(salesMonth)} ARS · {usd!.label} {whole(usd!.rate)}
          </p>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span className="font-semibold">
          Cobrado {prefix} {whole(collectedShown)}
        </span>
        <span className="text-white/65">
          {salesCount} {salesCount === 1 ? "venta" : "ventas"} en el período
        </span>
        <Link
          href="/dashboard/sales"
          className="ml-auto inline-flex items-center gap-1 text-white/80 transition hover:text-white"
        >
          Ver ventas <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

type MetricRow = {
  label: string;
  hint: string;
  value: string;
  tone?: "default" | "success" | "warning" | "info";
};

const toneClass: Record<NonNullable<MetricRow["tone"]>, string> = {
  default: "text-foreground",
  success: "text-success",
  warning: "text-warning",
  info: "text-information",
};

/** White companion list next to the hero (label + hint on the left, figure on the right). */
function HeroMetrics({ rows }: { rows: MetricRow[] }) {
  return (
    <section className="flex flex-col justify-center rounded-3xl bg-card px-5 py-2 shadow-card dark:border dark:border-border dark:shadow-none">
      {rows.map((row, index) => (
        <div
          key={row.label}
          className={cn(
            "flex items-center justify-between gap-4 py-3.5",
            index > 0 && "border-t border-border/70",
          )}
        >
          <div>
            <p className="text-[13px] font-medium text-foreground">{row.label}</p>
            <p className="text-[11.5px] text-muted-foreground">{row.hint}</p>
          </div>
          <p className={cn("font-mono text-lg font-bold tabular-nums", toneClass[row.tone ?? "default"])}>
            {row.value}
          </p>
        </div>
      ))}
    </section>
  );
}

export { HeroMetrics, SalesHero };
export type { MetricRow };

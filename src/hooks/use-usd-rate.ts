"use client";

import { useEffect, useState } from "react";

import { exchangeRateService } from "@/services/apple/apple.service";

export type UsdRate = {
  /** ARS per USD. */
  rate: number;
  /** "Tu cotización" when the shop set one, otherwise the market source (e.g. BLUE). */
  label: string;
  /** Market blue sell price, shown in the top bar chip. */
  blue: number | null;
};

/**
 * The USD rate used to show business figures in dollars, like phone shops
 * think about them: the shop's own rate when it set one, otherwise the blue
 * market sell price. Needs apple.devices.read (Apple and Android shops have
 * it); without it, or if both lookups fail, resolves to null and callers
 * fall back to pesos.
 */
export function useUsdRate(enabled: boolean): UsdRate | null {
  const [value, setValue] = useState<UsdRate | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    Promise.allSettled([exchangeRateService.current(), exchangeRateService.market()]).then(
      ([own, market]) => {
        if (cancelled) return;
        const blueEntry =
          market.status === "fulfilled"
            ? market.value.find((entry) => entry.source === "BLUE")
            : undefined;
        const blue = blueEntry?.sell ?? null;
        const ownRate =
          own.status === "fulfilled" && own.value.current ? Number(own.value.current.rate) : null;
        if (ownRate && ownRate > 0) {
          setValue({ rate: ownRate, label: "Tu cotización", blue });
        } else if (blue && blue > 0) {
          setValue({ rate: blue, label: "Dólar blue", blue });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return value;
}

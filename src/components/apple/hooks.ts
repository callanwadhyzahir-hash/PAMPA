'use client';

import { useCallback, useEffect, useState } from 'react';

import { exchangeRateService, type ExchangeRateEntry } from '@/services/apple/apple.service';
import { warehousesService, type Warehouse } from '@/services/inventory/warehouses.service';

/** Current USD → ARS rate of the company (null until one is loaded). */
export function useUsdRate() {
  const [entry, setEntry] = useState<ExchangeRateEntry | null>(null);
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setEntry((await exchangeRateService.current()).current);
    } catch {
      setEntry(null);
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);
  return { rate: entry ? Number(entry.rate) : null, entry, loaded, refresh };
}

export function useWarehouses() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  useEffect(() => {
    let active = true;
    warehousesService
      .list()
      .then((items) => active && setWarehouses(items))
      .catch(() => active && setWarehouses([]));
    return () => {
      active = false;
    };
  }, []);
  return warehouses;
}

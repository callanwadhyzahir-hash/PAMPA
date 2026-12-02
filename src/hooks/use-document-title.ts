"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

type TitledRoute = { label: string; href: string };

/**
 * Sets the browser tab title from the navigation entry that best matches the
 * current path ("Productos · PAMPA"). Client-rendered sections cannot export
 * per-page metadata, so the shells derive it from their own navigation.
 */
export function useDocumentTitle(routes: TitledRoute[], suffix = "PAMPA") {
  const pathname = usePathname();
  useEffect(() => {
    const match = routes
      .filter(
        (route) => pathname === route.href || pathname.startsWith(`${route.href}/`),
      )
      .sort((a, b) => b.href.length - a.href.length)[0];
    document.title = match ? `${match.label} · ${suffix}` : suffix;
  }, [pathname, routes, suffix]);
}

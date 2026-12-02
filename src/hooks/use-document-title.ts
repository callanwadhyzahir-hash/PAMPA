"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

type TitledRoute = { label: string; href: string };

/**
 * Keeps the browser tab title at `title`. Next.js re-applies the root
 * metadata title after client navigations, which can land after our effect,
 * so the <title> element is watched and restored while this hook is mounted.
 */
export function useStickyDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [title]);
}

/**
 * Sets the browser tab title from the navigation entry that best matches the
 * current path ("Productos · PAMPA"). Client-rendered sections cannot export
 * per-page metadata, so the shells derive it from their own navigation.
 */
export function useDocumentTitle(routes: TitledRoute[], suffix = "PAMPA") {
  const pathname = usePathname();
  const match = routes
    .filter(
      (route) => pathname === route.href || pathname.startsWith(`${route.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
  useStickyDocumentTitle(match ? `${match.label} · ${suffix}` : suffix);
}

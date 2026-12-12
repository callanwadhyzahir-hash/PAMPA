"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

/**
 * Toggles a `.dark` class on <html> (see the `@custom-variant dark` rule in
 * globals.css) and persists the choice in localStorage. Defaults to the clean
 * light theme. The storage key was bumped with the 2026-12 redesign so
 * everyone starts on light once; the dark theme stays one toggle away.
 */
function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      storageKey="pampa-theme-v2"
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}

export { ThemeProvider };

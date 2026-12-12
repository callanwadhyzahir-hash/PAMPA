"use client";

import type { ComponentType } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";
import type { BusinessVertical } from "@/types/auth";

type NavigationItem = {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  /** Required permission; with a list, any one of them is enough. */
  permission?: string | string[];
  section?: string;
  /** Pending-work counter shown next to the label (hidden when 0). */
  badge?: number;
  /** Only shown to companies of these business verticals. */
  vertical?: BusinessVertical | BusinessVertical[];
  /** Only shown when the phone shop also does repairs (Android shops always do). */
  requiresRepairs?: boolean;
};

type SidebarProps = {
  items: NavigationItem[];
  /** Shown in the top-left block instead of the PAMPA wordmark. */
  companyName?: string;
  className?: string;
  /** Called after a nav Link is activated — used to close the mobile Sheet. */
  onNavigate?: () => void;
};

/** One hue per navigation section (in order), used for the item icons. */
const SECTION_ICON_COLORS = [
  "text-[#315efb]",
  "text-[#f97316]",
  "text-[#7c3aed]",
  "text-[#e11d48]",
  "text-[#0f8f86]",
  "text-[#16a34a]",
  "text-[#d97706]",
  "text-[#0284c7]",
];

/** Initials for the company monogram: first letters of the first two words. */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "P").slice(0, 2)).toUpperCase();
}

function Sidebar({ items, className, onNavigate, companyName }: SidebarProps) {
  const pathname = usePathname();
  const sections = Array.from(new Set(items.map((item) => item.section ?? "")));
  const iconColor = (section?: string) =>
    SECTION_ICON_COLORS[Math.max(0, sections.indexOf(section ?? "")) % SECTION_ICON_COLORS.length];
  // Only the most specific match is active (Stock vs Stock › Ingresos).
  const activeHref = items
    .map((item) => item.href)
    .filter(
      (href) =>
        pathname === href ||
        (href !== "/dashboard" && pathname.startsWith(`${href}/`)),
    )
    .sort((a, b) => b.length - a.length)[0];

  return (
    <aside
      className={cn(
        "flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar/60 px-3 py-5 text-sidebar-foreground backdrop-blur-sm",
        className,
      )}
    >
      <div className="flex items-center gap-3 rounded-2xl px-2 py-1.5">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#315efb] via-[#7c3aed] to-[#f97316] font-display text-sm font-extrabold text-white shadow-[0_8px_18px_-8px_rgb(49_94_251/70%)]"
          aria-hidden
        >
          {initials(companyName || "PAMPA")}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate font-display text-[15px] font-bold tracking-[-0.02em] text-sidebar-foreground">
            {companyName || "PAMPA"}
          </span>
          <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            PAMPA
          </span>
        </span>
      </div>

      <nav
        className="mt-8 min-h-0 flex-1 space-y-1 overflow-y-auto"
        aria-label="Navegación principal"
        data-tour="sidebar-root"
      >
        {items.map(({ label, href, icon: Icon, section, badge }, index) => {
          const active = href === activeHref;
          return (
            <div key={href}>
              {section && section !== items[index - 1]?.section ? (
                <p className={cn("mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground/80", index === 0 ? "mt-0" : "mt-6")}>
                  {section}
                </p>
              ) : null}
              <Link
                href={href}
                onClick={onNavigate}
                className={cn(
                  "group relative flex h-10 items-center gap-3 rounded-full px-3.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
                  active
                    ? "font-semibold text-primary-foreground"
                    : "font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active"
                    className="absolute inset-0 -z-10 rounded-full bg-primary shadow-cta"
                    transition={{ duration: 0.2 }}
                  />
                )}

                <Icon className={cn("relative size-4 transition-transform group-hover:scale-110", active ? "text-primary-foreground" : iconColor(section))} />

                <span className="relative">{label}</span>
                {badge ? (
                  <span
                    className="relative ml-auto rounded-full bg-destructive px-1.5 py-0.5 text-[11px] font-semibold leading-none text-destructive-foreground"
                    aria-label={`${badge} pendientes`}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                ) : null}
              </Link>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

export { Sidebar };
export type { NavigationItem, SidebarProps };

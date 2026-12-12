import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

type StatCardTone = "neutral" | "warning" | "destructive";
type StatCardAccent = "blue" | "green" | "amber" | "violet" | "rose" | "teal" | "slate";

/** Soft tinted chip behind the icon; the figure itself stays ink. */
const accentChip: Record<StatCardAccent, string> = {
  blue: "bg-[#e9efff] text-[#2448b7] dark:bg-[#315efb]/20 dark:text-[#8aa6ff]",
  green: "bg-[#e3f5ec] text-[#237a55] dark:bg-[#237a55]/25 dark:text-[#5fd39a]",
  amber: "bg-[#fff1dc] text-[#b45309] dark:bg-[#b45309]/25 dark:text-[#f5b453]",
  violet: "bg-[#f1e9ff] text-[#7c3aed] dark:bg-[#7c3aed]/25 dark:text-[#c4a5ff]",
  rose: "bg-[#ffe8ec] text-[#e11d48] dark:bg-[#e11d48]/25 dark:text-[#fb7185]",
  teal: "bg-[#ddf6f4] text-[#0f8f86] dark:bg-[#0f8f86]/25 dark:text-[#5eead4]",
  slate: "bg-muted text-muted-foreground",
};

const toneAccent: Record<StatCardTone, StatCardAccent | null> = {
  neutral: null,
  warning: "amber",
  destructive: "rose",
};

type StatCardProps = {
  label: string;
  value: string;
  detail?: ReactNode;
  icon?: ReactNode;
  /** Alert states (stock bajo / sin stock) override the accent. */
  tone?: StatCardTone;
  accent?: StatCardAccent;
};

function StatCard({ label, value, detail, icon, tone = "neutral", accent = "slate" }: StatCardProps) {
  const chip = accentChip[toneAccent[tone] ?? accent];
  return (
    <Card className="gap-0 py-0">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
          {icon && (
            <span className={cn("grid size-9 place-items-center rounded-xl [&_svg]:size-[18px]", chip)}>
              {icon}
            </span>
          )}
        </div>
        <p className="mt-2 font-mono text-[26px] font-bold leading-tight tracking-[-0.02em] text-foreground tabular-nums">
          {value}
        </p>
        {detail && <div className="mt-1.5 text-[12px] text-muted-foreground">{detail}</div>}
      </CardContent>
    </Card>
  );
}

export { StatCard };
export type { StatCardAccent, StatCardTone };

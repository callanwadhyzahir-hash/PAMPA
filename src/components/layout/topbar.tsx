import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type TopbarProps = {
  left?: ReactNode;
  right?: ReactNode;
  className?: string;
};

function Topbar({ left, right, className }: TopbarProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-border/80 bg-background/75 px-3 backdrop-blur-md sm:px-6",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">{left}</div>
      <div className="flex shrink-0 items-center gap-0.5 sm:gap-3">{right}</div>
    </header>
  );
}

export { Topbar };
export type { TopbarProps };

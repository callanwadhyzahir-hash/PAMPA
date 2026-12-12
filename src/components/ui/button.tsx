import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full text-[13px] font-semibold whitespace-nowrap transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      // "default" is the neutral ERP button (white pill + soft hairline). The
      // single dominant action per view uses variant="lime" (historical name):
      // the solid ink pill.
      variant: {
        default: "border border-black/10 bg-card text-foreground shadow-[0_1px_2px_rgb(23_25_35/5%)] hover:bg-secondary dark:border-border",
        lime: "bg-primary text-primary-foreground shadow-cta hover:bg-primary/90",
        outline: "border border-black/10 bg-transparent text-foreground hover:bg-secondary/70 dark:border-border",
        secondary: "bg-secondary text-secondary-foreground hover:bg-accent",
        ghost: "text-muted-foreground hover:bg-secondary hover:text-foreground",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        link: "text-information hover:text-information/80 underline-offset-4 hover:underline",
      },
      size: { sm: "h-8 px-3 text-xs", default: "h-9 px-4", lg: "h-11 px-6 text-sm", icon: "size-9" },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

function Button({ className, variant, size, ...props }: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return <ButtonPrimitive className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };

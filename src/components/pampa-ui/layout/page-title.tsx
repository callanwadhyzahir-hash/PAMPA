import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

type PageTitleProps = ComponentProps<'div'> & {
  title: string;
  description?: ReactNode;
};

function PageTitle({ title, description, className, ...props }: PageTitleProps) {
  return (
    <div className={cn('space-y-1', className)} {...props}>
      <h1 className="text-2xl font-bold tracking-[-0.03em] sm:text-[32px] sm:leading-tight">{title}</h1>
      {description ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

export { PageTitle };
export type { PageTitleProps };

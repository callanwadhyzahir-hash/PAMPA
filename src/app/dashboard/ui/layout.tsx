import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';

// Internal component showcase: available in development only.
export default function UiShowcaseLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound();
  return children;
}

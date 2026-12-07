import Link from "next/link";
import type { ReactNode } from "react";

import { LEGAL } from "@/lib/legal";

const LEGAL_LINKS = [
  { href: "/terminos", label: "Términos y Condiciones" },
  { href: "/privacidad", label: "Política de privacidad" },
  { href: "/arrepentimiento", label: "Botón de arrepentimiento" },
];

export function LegalDocument({
  eyebrow,
  title,
  updated = LEGAL.lastUpdated,
  children,
}: {
  eyebrow: string;
  title: string;
  /** Overrides the shared date when only this document changed. */
  updated?: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-void-black px-5 py-16 text-phosphor-white sm:px-8">
      <article className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="text-body-sm text-lime-pulse underline underline-offset-4"
        >
          Volver a PAMPA
        </Link>
        <p className="mt-12 font-mono text-caption uppercase tracking-[.16em] text-lime-pulse">
          {eyebrow}
        </p>
        <h1 className="mt-4 text-heading-lg tracking-[-0.02em]">{title}</h1>
        <p className="mt-3 text-body-sm text-sage-60">
          Última actualización: {updated}
        </p>
        <div className="mt-10 space-y-8 text-body leading-8 text-sage-60">
          {children}
        </div>
        <nav className="mt-16 flex flex-wrap gap-x-6 gap-y-2 border-t border-deep-fern/40 pt-6 text-body-sm">
          {LEGAL_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-fern-link underline underline-offset-4 hover:text-phosphor-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </article>
    </main>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="text-subheading font-medium text-phosphor-white">
        {title}
      </h2>
      <div className="mt-2 space-y-3">{children}</div>
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-6">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

export function ContactEmail() {
  return (
    <a
      className="text-lime-pulse underline underline-offset-4"
      href={`mailto:${LEGAL.contactEmail}`}
    >
      {LEGAL.contactEmail}
    </a>
  );
}

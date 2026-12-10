import { ArrowUpRight } from "lucide-react";

import { MagneticButton } from "@/components/landing/magnetic-button";
import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";
import { LEGAL } from "@/lib/legal";

const legalLinks = [
  ["/terminos", "Términos y Condiciones"],
  ["/privacidad", "Privacidad"],
  ["/arrepentimiento", "Botón de arrepentimiento"],
] as const;

export function LandingFooter() {
  return (
    <footer className="relative overflow-hidden bg-ground-iron">
      <SignalPulseBackground />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 left-1/2 h-[420px] w-[900px] -translate-x-1/2 rounded-full bg-lime-pulse/10 blur-[130px]"
      />

      <div className="relative z-10 mx-auto max-w-[1280px] px-5 pt-20 pb-16 text-center sm:px-8">
        <Reveal>
          <h2 className="mx-auto max-w-xl text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
            Empezá a vender en todos lados.
          </h2>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="mx-auto mt-5 max-w-lg text-body leading-7 text-sage-60">
            Creá tu cuenta y te acompañamos en la puesta en marcha.
          </p>
        </Reveal>
        <Reveal delay={0.16}>
          <div className="mt-9 flex flex-col items-center gap-4">
            <MagneticButton
              href="/register"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-lime-pulse px-7 py-4 text-body-sm font-medium text-void-black shadow-[0_0_40px_-8px] shadow-lime-pulse/60 transition-colors duration-300 ease-out hover:bg-mint-frost"
            >
              Crear mi cuenta <ArrowUpRight className="size-4" />
            </MagneticButton>
            <a
              href="/login"
              className="text-body-sm text-sage-60 underline-offset-4 transition-colors duration-300 ease-out hover:text-phosphor-white hover:underline"
            >
              ¿Ya tenés cuenta? Iniciar sesión
            </a>
          </div>
        </Reveal>
      </div>

      <div className="relative z-10 border-t border-phosphor-blue-black">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-5 py-8 text-body-sm sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-display text-subheading font-medium tracking-[-0.02em] text-phosphor-white">
              PAMPA<span className="text-lime-pulse">.</span>
            </p>
            <p className="mt-1 font-mono text-caption text-deep-fern">
              © {new Date().getFullYear()} PAMPA{LEGAL.holderName ? ` · ${LEGAL.holderName}` : ""} · Hecho en Argentina
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sage-60" aria-label="Legal y contacto">
            <a href={`mailto:${LEGAL.contactEmail}`} className="hover:text-phosphor-white">
              {LEGAL.contactEmail}
            </a>
            {legalLinks.map(([href, label]) => (
              <a key={href} href={href} className="hover:text-phosphor-white">
                {label}
              </a>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}

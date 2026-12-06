import { Bot, Sparkles } from "lucide-react";

import { Reveal } from "@/components/landing/reveal";
import { SignalPulseBackground } from "@/components/landing/signal-pulse-background";

const prompts = ["¿Qué vendí más esta semana?", "¿Qué productos se están por quedar sin stock?", "Ajustá el stock del termo a 14 unidades"];

export function AiAssistant() {
  return (
    <section id="ia" className="relative overflow-hidden border-b border-phosphor-blue-black bg-void-black">
      <SignalPulseBackground />
      <div className="relative z-10 mx-auto grid max-w-[1280px] gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:py-24">
        <Reveal className="order-2 lg:order-1">
          <ChatMockup />
        </Reveal>

        <div className="order-1 lg:order-2">
          <Reveal>
            <p className="inline-flex items-center gap-2 font-mono text-caption font-medium uppercase tracking-[0.16em] text-moss-70">
              <Sparkles className="size-3.5 text-lime-pulse" /> PAMPA IA
            </p>
          </Reveal>
          <Reveal delay={0.08}>
            <h2 className="mt-4 text-heading leading-[1.1] tracking-[-0.02em] text-phosphor-white sm:text-heading-lg">
              Preguntale a tu negocio.
            </h2>
          </Reveal>
          <Reveal delay={0.16}>
            <p className="mt-5 max-w-md text-body leading-7 text-sage-60">
              Un asistente que conoce tus ventas, tu stock y tus productos. Respuestas claras en segundos, sin armar reportes. Y
              cuando propone un cambio, vos decidís si lo confirmás.
            </p>
          </Reveal>
          <Reveal delay={0.24}>
            <ul className="mt-8 flex flex-col gap-2.5">
              {prompts.map((prompt) => (
                <li
                  key={prompt}
                  className="w-fit rounded-full border border-circuit-border bg-carbon-veil px-4 py-2 text-body-sm text-sage-60"
                >
                  “{prompt}”
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function ChatMockup() {
  return (
    <div className="relative mx-auto w-full max-w-xl" aria-hidden="true">
      <div className="absolute -inset-8 -z-10 rounded-full bg-lime-pulse/10 blur-[90px]" />
      <div className="rounded-2xl border border-circuit-border bg-ground-iron p-4 shadow-2xl shadow-black/40 sm:p-5">
        <div className="flex items-center gap-2 border-b border-circuit-border/60 pb-3">
          <span className="grid size-7 place-items-center rounded-lg bg-lime-pulse/15">
            <Bot className="size-4 text-lime-pulse" />
          </span>
          <p className="text-body-sm font-medium text-phosphor-white">PAMPA IA</p>
          <span className="ml-auto font-mono text-caption uppercase tracking-[0.1em] text-sage-40">Vista conceptual</span>
        </div>

        <div className="mt-4 flex flex-col gap-3">
          <p className="ml-auto max-w-[80%] rounded-2xl rounded-br-md bg-lime-pulse px-4 py-2.5 text-body-sm text-void-black">
            ¿Qué productos se están por quedar sin stock?
          </p>

          <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-circuit-border/60 bg-carbon-veil px-4 py-3 text-body-sm text-sage-60">
            <p className="text-phosphor-white">Hay 3 productos por debajo del mínimo en Depósito Centro:</p>
            <ul className="mt-2 grid gap-1.5">
              {[
                ["Termo 1L acero", "2 u. · mín. 5"],
                ["Yerba Mate 1kg", "8 u. · mín. 20"],
                ["Bombilla alpaca", "1 u. · mín. 4"],
              ].map(([name, detail]) => (
                <li key={name} className="flex items-center justify-between gap-4 border-b border-circuit-border/30 pb-1.5 last:border-0">
                  <span>{name}</span>
                  <span className="font-mono text-caption text-moss-80">{detail}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="max-w-[88%] rounded-2xl rounded-bl-md border border-lime-pulse/40 bg-carbon-veil px-4 py-3">
            <p className="text-body-sm text-phosphor-white">Propuesta: ajustar “Termo 1L acero” a 14 unidades.</p>
            <div className="mt-3 flex gap-2">
              <span className="rounded-full bg-lime-pulse px-3 py-1 text-caption font-medium text-void-black">Confirmar</span>
              <span className="rounded-full border border-circuit-border px-3 py-1 text-caption text-sage-60">Descartar</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, type ComponentType } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  Ban,
  Bot,
  Boxes,
  DollarSign,
  Coins,
  Smartphone,
  Store,
  Warehouse,
  Wrench,
  ShoppingBag,
  Building2,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { AppleBusinessProfile, BusinessVertical } from "@/types/auth";

export interface BusinessSetup {
  vertical: BusinessVertical;
  profile?: AppleBusinessProfile;
}

type Answers = Partial<AppleBusinessProfile> & { vertical?: BusinessVertical };
type StepKey = "vertical" | keyof AppleBusinessProfile;

interface Option {
  value: string | boolean;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

interface Step {
  key: StepKey;
  title: string;
  helper: string;
  options: Option[];
}

const STEPS: Record<StepKey, Step> = {
  vertical: {
    key: "vertical",
    title: "¿A qué se dedica tu negocio?",
    helper: "Así preparamos PAMPA para tu forma de trabajar.",
    options: [
      { value: "APPLE", label: "iPhone y productos Apple", description: "Venta de equipos, accesorios y/o servicio técnico.", icon: Smartphone },
      { value: "ANDROID", label: "Celulares Android", description: "Servicio técnico, venta de equipos y accesorios Samsung, Motorola, Xiaomi y más.", icon: Bot },
      { value: "GENERAL", label: "Otro rubro", description: "Comercio, distribuidora, almacén, indumentaria y más.", icon: Store },
    ],
  },
  activity: {
    key: "activity",
    title: "¿Qué hace tu negocio?",
    helper: "Si hacés reparaciones, activamos las órdenes de servicio técnico.",
    options: [
      { value: "SALES", label: "Solo ventas", description: "Vendemos equipos y accesorios.", icon: ShoppingBag },
      { value: "SALES_AND_REPAIR", label: "Ventas y servicio técnico", description: "Vendemos y también reparamos equipos.", icon: Wrench },
    ],
  },
  salesChannel: {
    key: "salesChannel",
    title: "¿A quién le vendés?",
    helper: "Con mayoristas manejás listas de precios distintas para revendedores.",
    options: [
      { value: "RETAIL", label: "Minorista", description: "Al consumidor final.", icon: Store },
      { value: "RETAIL_AND_WHOLESALE", label: "Minorista y mayorista", description: "Al público y a revendedores.", icon: Building2 },
      { value: "WHOLESALE", label: "Solo mayorista", description: "A revendedores y otros comercios.", icon: Warehouse },
    ],
  },
  acceptsTradeIns: {
    key: "acceptsTradeIns",
    title: "¿Tomás equipos usados como parte de pago?",
    helper: "El plan canje suma el usado al stock con su IMEI, batería y costo.",
    options: [
      { value: true, label: "Sí, hacemos plan canje", description: "Recibimos usados en parte de pago.", icon: ArrowLeftRight },
      { value: false, label: "No", description: "Solo cobramos con dinero.", icon: Ban },
    ],
  },
  priceCurrency: {
    key: "priceCurrency",
    title: "¿En qué moneda manejás tus precios?",
    helper: "Podés cobrar en pesos aunque tus precios estén en dólares.",
    options: [
      { value: "USD", label: "En dólares", description: "Costos y precios en USD.", icon: DollarSign },
      { value: "ARS", label: "En pesos", description: "Todo en ARS.", icon: Coins },
      { value: "BOTH", label: "Ambas", description: "Según el producto.", icon: Boxes },
    ],
  },
};

const APPLE_FLOW: StepKey[] = ["vertical", "activity", "salesChannel", "acceptsTradeIns", "priceCurrency"];
/** Android shops always repair and sell to the public: no activity or channel questions. */
const ANDROID_FLOW: StepKey[] = ["vertical", "acceptsTradeIns", "priceCurrency"];

function flowFor(vertical: BusinessVertical | undefined): StepKey[] {
  if (vertical === "APPLE") return APPLE_FLOW;
  if (vertical === "ANDROID") return ANDROID_FLOW;
  return ["vertical"];
}

export function BusinessQuestionnaire({ initial, onComplete }: { initial?: BusinessSetup | null; onComplete: (setup: BusinessSetup) => void }) {
  const [answers, setAnswers] = useState<Answers>(() => (initial ? { vertical: initial.vertical, ...initial.profile } : {}));
  const [index, setIndex] = useState(0);

  const flow = flowFor(answers.vertical);
  const step = STEPS[flow[index]];
  const selected = answers[step.key];

  function choose(value: string | boolean) {
    const next = { ...answers, [step.key]: value } as Answers;
    setAnswers(next);
    const nextFlow = flowFor(next.vertical);
    if (index + 1 < nextFlow.length) {
      setIndex(index + 1);
      return;
    }
    if (next.vertical === "APPLE" || next.vertical === "ANDROID") {
      const android = next.vertical === "ANDROID";
      onComplete({
        vertical: next.vertical,
        profile: {
          activity: android ? "SALES_AND_REPAIR" : next.activity!,
          salesChannel: android ? "RETAIL" : next.salesChannel!,
          acceptsTradeIns: next.acceptsTradeIns!,
          priceCurrency: next.priceCurrency!,
        },
      });
    } else {
      onComplete({ vertical: "GENERAL" });
    }
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        {index > 0 ? (
          <button type="button" onClick={() => setIndex(index - 1)} className="grid size-8 place-items-center rounded-lg border border-border text-muted-foreground hover:text-foreground" aria-label="Pregunta anterior">
            <ArrowLeft className="size-4" />
          </button>
        ) : null}
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {flow.length > 1 ? `Paso ${index + 1} de ${flow.length}` : "Antes de empezar"}
        </p>
      </div>
      {flow.length > 1 ? (
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {flow.map((key, i) => (
            <span key={key} className={cn("h-1 flex-1 rounded-full transition-colors", i <= index ? "bg-primary" : "bg-border")} />
          ))}
        </div>
      ) : null}

      <h2 className="mt-6 text-heading-sm font-medium tracking-[-0.02em]">{step.title}</h2>
      <p className="mt-2 text-body-sm text-muted-foreground">{step.helper}</p>

      <div role="radiogroup" aria-label={step.title} className="mt-6 grid gap-3">
        {step.options.map(({ value, label, description, icon: Icon }) => {
          const active = selected === value;
          return (
            <button
              key={String(value)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => choose(value)}
              className={cn(
                "flex w-full items-center gap-4 rounded-xl border bg-surface p-4 text-left transition-colors hover:border-primary/60",
                active ? "border-primary ring-1 ring-primary" : "border-border",
              )}
            >
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg border", active ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground")}>
                <Icon className="size-5" />
              </span>
              <span>
                <span className="block text-body-sm font-medium text-foreground">{label}</span>
                <span className="block text-xs leading-5 text-muted-foreground">{description}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const LABELS = {
  activity: { SALES: "Solo ventas", SALES_AND_REPAIR: "Ventas y servicio técnico" },
  salesChannel: { RETAIL: "Minorista", RETAIL_AND_WHOLESALE: "Minorista y mayorista", WHOLESALE: "Mayorista" },
  priceCurrency: { USD: "Precios en USD", ARS: "Precios en pesos", BOTH: "Precios en USD y pesos" },
} as const;

/** Short human summary of the answers, e.g. "iPhone · Ventas y servicio técnico · Minorista". */
export function describeBusinessSetup(setup: BusinessSetup): string {
  if (setup.vertical === "ANDROID" && setup.profile) {
    return [
      "Celulares Android",
      "Servicio técnico, equipos y accesorios",
      setup.profile.acceptsTradeIns ? "Plan canje" : null,
      LABELS.priceCurrency[setup.profile.priceCurrency],
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (setup.vertical !== "APPLE" || !setup.profile) return "Otro rubro";
  const { activity, salesChannel, acceptsTradeIns, priceCurrency } = setup.profile;
  return [
    "iPhone y Apple",
    LABELS.activity[activity],
    LABELS.salesChannel[salesChannel],
    acceptsTradeIns ? "Plan canje" : null,
    LABELS.priceCurrency[priceCurrency],
  ]
    .filter(Boolean)
    .join(" · ");
}

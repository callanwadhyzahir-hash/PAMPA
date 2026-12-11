'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, Circle, LoaderCircle, MessageCircle, ShieldCheck, ThumbsDown, ThumbsUp, Wrench } from 'lucide-react';

import { REPAIR_STATUS_FLOW, ars, formatDate, orderNumber, whatsappLink } from '@/lib/apple';
import { repairsService, type PublicRepair } from '@/services/apple/apple.service';

const STEPS: Array<{ status: (typeof REPAIR_STATUS_FLOW)[number]; label: string }> = [
  { status: 'RECEIVED', label: 'Recibido' },
  { status: 'DIAGNOSING', label: 'Diagnóstico' },
  { status: 'IN_REPAIR', label: 'En reparación' },
  { status: 'READY', label: 'Listo para retirar' },
  { status: 'DELIVERED', label: 'Entregado' },
];

function stepIndex(status: PublicRepair['status']): number {
  if (status === 'WAITING_APPROVAL') return 1;
  if (status === 'WAITING_PARTS') return 2;
  return STEPS.findIndex((step) => step.status === status);
}

export default function PublicRepairTrackingPage() {
  const params = useParams<{ token: string }>();
  const [repair, setRepair] = useState<PublicRepair | null>(null);
  const [error, setError] = useState(false);
  const [deciding, setDeciding] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [decideError, setDecideError] = useState<string | null>(null);

  async function decide(decision: 'APPROVED' | 'REJECTED') {
    if (decision === 'REJECTED' && !window.confirm('¿Rechazar el presupuesto? Vas a poder retirar tu equipo sin reparar.')) return;
    setDeciding(decision);
    setDecideError(null);
    try {
      setRepair(await repairsService.decide(params.token, decision));
    } catch (reason) {
      setDecideError(reason instanceof Error ? reason.message : 'No pudimos registrar tu respuesta. Probá de nuevo.');
    } finally {
      setDeciding(null);
    }
  }

  useEffect(() => {
    repairsService.track(params.token).then(setRepair).catch(() => setError(true));
  }, [params.token]);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-50 p-6 text-center text-neutral-700">
        <div>
          <Wrench className="mx-auto size-8 text-neutral-400" />
          <p className="mt-3 font-medium">No encontramos esta orden.</p>
          <p className="text-sm text-neutral-500">Revisá el link o consultá en el local.</p>
        </div>
      </main>
    );
  }
  if (!repair) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-50">
        <LoaderCircle className="size-6 animate-spin text-neutral-400" />
      </main>
    );
  }

  const cancelled = repair.status === 'CANCELLED';
  const current = stepIndex(repair.status);
  const wa = whatsappLink(repair.shop.phone, `Hola! Consulto por mi orden ${orderNumber(repair.orderNumber)} (${repair.deviceModel}).`);

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-10 text-neutral-900">
      <div className="mx-auto max-w-lg space-y-5">
        <header className="text-center">
          <p className="text-sm font-medium uppercase tracking-wide text-neutral-500">{repair.shop.name}</p>
          <h1 className="mt-1 text-2xl font-semibold">Hola {repair.customerFirstName} 👋</h1>
          <p className="text-neutral-600">Este es el estado de tu {repair.deviceModel}</p>
        </header>

        <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-neutral-200">
          <div className="flex items-center justify-between">
            <span className="text-sm text-neutral-500">Orden {orderNumber(repair.orderNumber)}</span>
            {repair.isWarranty ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"><ShieldCheck className="size-3.5" />Garantía</span> : null}
          </div>
          <p className={`mt-2 text-xl font-semibold ${cancelled ? 'text-red-600' : repair.status === 'READY' ? 'text-emerald-600' : ''}`}>{repair.statusLabel}</p>
          {repair.status === 'READY' ? <p className="text-sm text-neutral-600">¡Ya podés pasar a retirarlo!</p> : null}
          {repair.canDecide ? (
            <div className="mt-4 space-y-3 rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200">
              {repair.diagnosis ? <p className="text-sm"><span className="text-neutral-500">Diagnóstico: </span>{repair.diagnosis}</p> : null}
              {repair.amount ? <p className="text-lg">Presupuesto: <strong>{ars(repair.amount)}</strong></p> : null}
              {repair.depositAmount ? <p className="text-sm text-neutral-600">Ya abonaste una seña de {ars(repair.depositAmount)}.</p> : null}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={!!deciding} onClick={() => void decide('APPROVED')} className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-3 font-medium text-white hover:bg-emerald-700 disabled:opacity-60">
                  {deciding === 'APPROVED' ? <LoaderCircle className="size-4 animate-spin" /> : <ThumbsUp className="size-4" />} Aprobar
                </button>
                <button type="button" disabled={!!deciding} onClick={() => void decide('REJECTED')} className="flex items-center justify-center gap-2 rounded-xl bg-white px-3 py-3 font-medium text-neutral-700 ring-1 ring-neutral-300 hover:bg-neutral-100 disabled:opacity-60">
                  {deciding === 'REJECTED' ? <LoaderCircle className="size-4 animate-spin" /> : <ThumbsDown className="size-4" />} Rechazar
                </button>
              </div>
              {decideError ? <p className="text-sm text-red-600">{decideError}</p> : null}
            </div>
          ) : repair.approvalStatus === 'APPROVED' && repair.status !== 'DELIVERED' ? (
            <p className="text-sm text-emerald-700">Aprobaste el presupuesto. ¡Gracias!</p>
          ) : repair.approvalStatus === 'REJECTED' && repair.status === 'WAITING_APPROVAL' ? (
            <p className="text-sm text-neutral-600">Rechazaste el presupuesto. Te avisamos cuando puedas retirar tu equipo.</p>
          ) : null}

          {!cancelled ? (
            <ol className="mt-6 space-y-4">
              {STEPS.map((step, index) => {
                const done = index < current || repair.status === 'DELIVERED';
                const active = index === current && repair.status !== 'DELIVERED';
                return (
                  <li key={step.status} className="flex items-center gap-3">
                    {done ? <CheckCircle2 className="size-5 text-emerald-600" /> : active ? <LoaderCircle className="size-5 animate-spin text-sky-600" /> : <Circle className="size-5 text-neutral-300" />}
                    <span className={done || active ? 'font-medium' : 'text-neutral-400'}>{step.label}</span>
                  </li>
                );
              })}
            </ol>
          ) : null}

          <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-neutral-100 pt-4 text-sm">
            <div><dt className="text-neutral-500">Ingresó</dt><dd>{formatDate(repair.receivedAt)}</dd></div>
            {repair.promisedAt ? <div><dt className="text-neutral-500">Fecha estimada</dt><dd>{formatDate(repair.promisedAt)}</dd></div> : null}
            {repair.amount && !repair.isWarranty ? <div><dt className="text-neutral-500">Importe</dt><dd>{ars(repair.amount)}</dd></div> : null}
            {repair.depositAmount ? <div><dt className="text-neutral-500">Seña abonada</dt><dd>{ars(repair.depositAmount)}</dd></div> : null}
            <div className="col-span-2"><dt className="text-neutral-500">Motivo</dt><dd>{repair.reportedIssue}</dd></div>
          </dl>
        </section>

        {repair.events.some((event) => event.note) ? (
          <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-neutral-200">
            <h2 className="font-medium">Novedades</h2>
            <ul className="mt-3 space-y-3 text-sm">
              {[...repair.events].reverse().filter((event) => event.note || event.statusLabel).map((event, index) => (
                <li key={index}>
                  <p className="text-xs text-neutral-500">{formatDate(event.createdAt, true)}{event.statusLabel ? ` · ${event.statusLabel}` : ''}</p>
                  {event.note ? <p>{event.note}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {wa ? (
          <a href={wa} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 font-medium text-white hover:bg-emerald-700">
            <MessageCircle className="size-5" /> Escribirle a {repair.shop.name}
          </a>
        ) : null}
        <p className="text-center text-xs text-neutral-400">Seguimiento con PAMPA</p>
      </div>
    </main>
  );
}

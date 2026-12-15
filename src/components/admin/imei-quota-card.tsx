"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/services/api";
import { imeiAdminService, type ImeiAdminCompany, type ImeiAdminOverview } from "@/services/platform-admin/imei-admin.service";

function message(reason: unknown) {
  return reason instanceof ApiError ? reason.message : "No se pudo completar la operación.";
}

const date = (value: string) => new Date(value).toLocaleDateString("es-AR");

/** Platform Admin: a company's stolen-IMEI allowance and the packs it has bought. */
export function ImeiQuotaCard({ companyId }: { companyId: string }) {
  const [data, setData] = useState<ImeiAdminCompany | null>(null);
  const [overview, setOverview] = useState<ImeiAdminOverview | null>(null);
  const [monthly, setMonthly] = useState("");
  const [packQty, setPackQty] = useState("50");
  const [packNote, setPackNote] = useState("");
  const [busy, setBusy] = useState<"monthly" | "pack" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [company, global] = await Promise.all([imeiAdminService.company(companyId), imeiAdminService.overview()]);
      setOverview(global);
      setData(company);
      setMonthly(String(company.monthlyIncluded));
    } catch (reason) {
      setError(message(reason));
    }
  }, [companyId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function saveMonthly(event: FormEvent) {
    event.preventDefault();
    const value = Number(monthly);
    if (!Number.isInteger(value) || value < 0) return;
    setBusy("monthly");
    setError(null);
    try {
      await imeiAdminService.setMonthlyIncluded(companyId, value);
      setNotice("Cupo mensual actualizado.");
      await load();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(null);
    }
  }

  async function addPack(event: FormEvent) {
    event.preventDefault();
    const quantity = Number(packQty);
    if (!Number.isInteger(quantity) || quantity < 1) return;
    setBusy("pack");
    setError(null);
    try {
      await imeiAdminService.addPack(companyId, quantity, packNote.trim());
      setNotice(`Se sumaron ${quantity} verificaciones.`);
      setPackNote("");
      await load();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>Verificaciones de IMEI robado</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 py-2">
        {overview ? (
          <p className={`text-body-sm ${overview.providerBalanceUsd !== null && overview.providerBalanceUsd < 2 ? "text-destructive" : "text-muted-foreground"}`}>
            {overview.configured
              ? `Cuenta imeicheck.net (compartida por todas las empresas): saldo ${overview.providerBalanceUsd === null ? "no disponible" : `US$ ${overview.providerBalanceUsd.toFixed(2)}`} · ${overview.paidChecks} verificaciones este mes ≈ US$ ${overview.estimatedCostUsd.toFixed(2)}`
              : "La verificación automática no está configurada en el servidor (falta IMEICHECK_API_KEY)."}
          </p>
        ) : null}
        {data ? (
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div><dt className="text-body-sm text-muted-foreground">Incluidas por mes</dt><dd className="text-lg font-semibold">{data.monthlyIncluded}</dd></div>
            <div><dt className="text-body-sm text-muted-foreground">Usadas este período</dt><dd className="text-lg font-semibold">{data.usedPeriod}</dd></div>
            <div><dt className="text-body-sm text-muted-foreground">Extra (packs)</dt><dd className="text-lg font-semibold">{data.extraBalance}</dd></div>
            <div><dt className="text-body-sm text-muted-foreground">Renueva</dt><dd className="text-lg font-semibold">{date(data.periodEnd)}</dd></div>
          </dl>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <form onSubmit={saveMonthly} className="space-y-2">
            <label className="text-body-sm font-medium" htmlFor="imei-monthly">Cupo mensual del plan</label>
            <div className="flex gap-2">
              <Input id="imei-monthly" type="number" min={0} value={monthly} onChange={(e) => setMonthly(e.target.value)} />
              <Button type="submit" variant="outline" disabled={busy !== null}>
                {busy === "monthly" && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Guardar
              </Button>
            </div>
          </form>
          <form onSubmit={addPack} className="space-y-2">
            <label className="text-body-sm font-medium" htmlFor="imei-pack">Sumar pack pagado</label>
            <div className="flex gap-2">
              <Input id="imei-pack" type="number" min={1} className="w-24" value={packQty} onChange={(e) => setPackQty(e.target.value)} />
              <Input placeholder="Nota (ej. transferencia 12/12)" value={packNote} onChange={(e) => setPackNote(e.target.value)} />
              <Button type="submit" variant="lime" disabled={busy !== null}>
                {busy === "pack" && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Sumar
              </Button>
            </div>
          </form>
        </div>

        {error ? <p role="alert" className="text-body-sm text-destructive">{error}</p> : null}
        {notice ? <p className="text-body-sm text-success">{notice}</p> : null}

        {data?.packs.length ? (
          <ul className="divide-y divide-border text-body-sm">
            {data.packs.map((pack) => (
              <li key={pack.id} className="flex justify-between gap-2 py-2">
                <span>+{pack.quantity} {pack.note ? `· ${pack.note}` : ""}</span>
                <span className="text-muted-foreground">{date(pack.created_at)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

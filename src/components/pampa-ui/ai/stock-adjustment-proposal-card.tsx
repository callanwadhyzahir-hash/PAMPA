"use client";

import { useState } from "react";
import { ArrowRight, Check, LoaderCircle, PackageCheck, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/api";
import type { StockAdjustmentProposal } from "@/services/ai/ai.service";
import { stockService } from "@/services/inventory/stock.service";

type CardState =
  | { status: "pending" }
  | { status: "confirming" }
  | { status: "done" }
  | { status: "cancelled" }
  | { status: "error"; message: string };

function formatQuantity(value: number) {
  return value.toLocaleString("es-AR", { maximumFractionDigits: 3 });
}

/**
 * A stock adjustment PAMPA IA prepared but did not apply. "Confirmar" calls
 * the regular POST /stock/adjustments with the user's own session, so the
 * backend re-checks stock.adjust, the tenant and that stock never goes
 * negative — the AI never writes anything itself.
 */
export function StockAdjustmentProposalCard({
  proposal,
}: {
  proposal: StockAdjustmentProposal;
}) {
  const [state, setState] = useState<CardState>({ status: "pending" });
  const inbound = proposal.movementType === "ADJUSTMENT_IN";
  const settled = state.status === "done" || state.status === "cancelled";

  async function confirm() {
    setState({ status: "confirming" });
    try {
      await stockService.adjust({
        productId: proposal.productId,
        ...(proposal.variantId ? { variantId: proposal.variantId } : {}),
        warehouseId: proposal.warehouseId,
        movementType: proposal.movementType,
        quantity: proposal.quantity,
        reason: proposal.reason,
      });
      setState({ status: "done" });
    } catch (error) {
      setState({
        status: "error",
        message:
          error instanceof ApiError && error.message
            ? error.message
            : "No pudimos aplicar el ajuste. Probá de nuevo.",
      });
    }
  }

  return (
    <div
      className={cn(
        "w-full max-w-[85%] space-y-2.5 rounded-sm border bg-card px-3 py-2.5 text-body-sm",
        state.status === "done" ? "border-primary/40" : "border-border",
        state.status === "cancelled" && "opacity-60",
      )}
    >
      <div className="flex items-center gap-2 text-caption font-medium text-muted-foreground">
        <PackageCheck className="size-3.5" aria-hidden />
        Ajuste de stock propuesto
      </div>

      <div className="space-y-0.5">
        <p className="font-medium text-foreground">
          {proposal.productName}
          {proposal.variantLabel ? ` · ${proposal.variantLabel}` : ""}
        </p>
        <p className="text-caption text-muted-foreground">
          SKU {proposal.sku} · {proposal.warehouseName}
        </p>
      </div>

      <div className="flex items-center gap-2 tabular-nums">
        <span className="text-muted-foreground">{formatQuantity(proposal.currentQuantity)}</span>
        <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="font-semibold text-foreground">
          {formatQuantity(proposal.resultingQuantity)} {proposal.unit}
        </span>
        <span className={cn("text-caption", inbound ? "text-primary" : "text-destructive")}>
          ({inbound ? "+" : "−"}
          {formatQuantity(proposal.quantity)})
        </span>
      </div>

      <p className="text-caption text-muted-foreground">Motivo: {proposal.reason}</p>

      {state.status === "done" && (
        <p className="flex items-center gap-1.5 text-caption font-medium text-primary">
          <Check className="size-3.5" aria-hidden />
          Stock actualizado.
        </p>
      )}
      {state.status === "cancelled" && (
        <p className="text-caption text-muted-foreground">Ajuste descartado. No se modificó nada.</p>
      )}
      {state.status === "error" && (
        <p className="text-caption text-destructive">{state.message}</p>
      )}

      {!settled && (
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => void confirm()}
            disabled={state.status === "confirming"}
          >
            {state.status === "confirming" ? (
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Check className="size-3.5" aria-hidden />
            )}
            Confirmar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setState({ status: "cancelled" })}
            disabled={state.status === "confirming"}
          >
            <X className="size-3.5" aria-hidden />
            Cancelar
          </Button>
        </div>
      )}
    </div>
  );
}

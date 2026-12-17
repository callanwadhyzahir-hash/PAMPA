import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { AI_AUDIO_PRICING_TABLE, AI_PRICING_TABLE } from './ai-pricing.config';

export interface AiCostInput {
  provider: string;
  model: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  at?: Date;
}

/**
 * Central money math for PAMPA IA. No service outside this class may
 * hardcode a $/token figure — see docs/pampa-ai-architecture.md §Pricing.
 * All arithmetic uses Prisma.Decimal (never JS floats) so the resulting
 * estimated_cost_usd is exact enough to persist in a financial ledger.
 */
@Injectable()
export class AiPricingService {
  /** Real cost of a completed request, from actual token counts. */
  calculate(input: AiCostInput): Prisma.Decimal {
    const entry = this.findEntry(
      input.provider,
      input.model,
      input.at ?? new Date(),
      AI_PRICING_TABLE,
    );
    const billableInput = Math.max(
      0,
      input.inputTokens - input.cachedInputTokens,
    );

    const inputCost = new Prisma.Decimal(billableInput)
      .mul(entry.inputPerMillion)
      .div(1_000_000);
    const cachedCost = new Prisma.Decimal(input.cachedInputTokens)
      .mul(entry.cachedInputPerMillion)
      .div(1_000_000);
    const outputCost = new Prisma.Decimal(input.outputTokens)
      .mul(entry.outputPerMillion)
      .div(1_000_000);

    return inputCost.add(cachedCost).add(outputCost);
  }

  /**
   * Conservative upper-bound cost for a request that hasn't been sent yet —
   * used by AiQuotaService.reserve() to hold quota before calling the
   * provider, since the real cost is only known after the response comes
   * back with real usage. Assumes zero cache hits (worst case) and the
   * request's full output-token cap.
   */
  estimateMax(input: {
    provider: string;
    model: string;
    estimatedInputTokens: number;
    maxOutputTokens: number;
    at?: Date;
  }): Prisma.Decimal {
    return this.calculate({
      provider: input.provider,
      model: input.model,
      inputTokens: input.estimatedInputTokens,
      cachedInputTokens: 0,
      outputTokens: input.maxOutputTokens,
      at: input.at,
    });
  }

  /** Cost of transcribing `seconds` of audio. */
  calculateAudio(input: {
    provider: string;
    model: string;
    seconds: number;
    at?: Date;
  }): Prisma.Decimal {
    const entry = this.findEntry(
      input.provider,
      input.model,
      input.at ?? new Date(),
      AI_AUDIO_PRICING_TABLE,
    );
    return new Prisma.Decimal(input.seconds).mul(entry.perMinute).div(60);
  }

  private findEntry<
    T extends { provider: string; model: string; effectiveFrom: string },
  >(provider: string, model: string, at: Date, table: readonly T[]): T {
    const atTime = at.getTime();
    const candidates = table.filter(
      (entry) =>
        entry.provider === provider &&
        matchesModel(entry.model, model) &&
        new Date(entry.effectiveFrom).getTime() <= atTime,
    );
    if (candidates.length === 0) {
      throw new Error(
        `No AI pricing entry configured for ${provider}/${model}. Add one to ai-pricing.config.ts.`,
      );
    }
    return candidates.reduce((latest, entry) =>
      entry.effectiveFrom > latest.effectiveFrom ? entry : latest,
    );
  }
}

/**
 * Providers echo back a dated snapshot of the requested alias (OpenAI
 * returns e.g. "gpt-5-mini-2025-08-07" for a "gpt-5-mini" request), and a
 * snapshot is billed at its alias' price — so "<alias>-YYYY-MM-DD" matches
 * the alias' entry. Anything else must match exactly.
 */
function matchesModel(entryModel: string, model: string): boolean {
  if (entryModel === model) return true;
  return new RegExp(
    `^${entryModel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d{4}-\\d{2}-\\d{2}$`,
  ).test(model);
}

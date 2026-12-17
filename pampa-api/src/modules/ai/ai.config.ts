import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import type { ReasoningEffort } from 'openai/resources/shared';

/**
 * Single source of truth for AI model names. Nothing outside this file may
 * write a model string literal — AiPricingService, OpenAiProvider and every
 * caller read AiConfigService.generalModel instead.
 */
export const AI_MODELS = {
  /** Used for every PAMPA IA operation (chat with tool-calling and the multimodal Carga inteligente de stock) — best cost/capability balance: vision, tools and JSON mode. */
  GENERAL: 'gpt-5-mini',
  /** Speech to text for dictated audios (billed per minute). */
  TRANSCRIPTION: 'gpt-transcribe',
} as const;

export const AI_PROVIDER_NAME = 'openai';

/**
 * Reads every PAMPA IA environment variable exactly once at boot. Never
 * throws when OPENAI_API_KEY is missing — `configured: false` is the
 * intended, non-fatal state (see docs/pampa-ai-architecture.md §Seguridad).
 * OPENAI_API_KEY itself is only ever exposed through this class' private
 * field; no getter, log line, or error message anywhere in the ai module
 * may print it.
 */
@Injectable()
export class AiConfigService {
  private readonly apiKey?: string;
  readonly configured: boolean;
  readonly generalModel: string = AI_MODELS.GENERAL;
  readonly transcriptionModel: string = AI_MODELS.TRANSCRIPTION;
  readonly providerName: string = AI_PROVIDER_NAME;

  /** USD value of one PAMPA IA credit. Credits = cost_usd / creditValueUsd — see AiCreditsService. */
  readonly creditValueUsd: Prisma.Decimal;
  /**
   * Includes the model's hidden reasoning tokens (gpt-5 family) — too low a
   * cap lets reasoning eat the whole budget and the reply comes back empty.
   */
  readonly chatMaxOutputTokens: number;
  /** gpt-5 reasoning effort. 'low' answers ERP questions well while keeping reasoning tokens (and cost/latency) small. */
  readonly reasoningEffort: ReasoningEffort;
  /** gpt-5 output verbosity for chat replies. 'low' keeps answers short (output tokens are the most expensive ones) without cutting tool usage or reasoning. */
  readonly chatVerbosity: 'low' | 'medium' | 'high';
  /** Max characters kept from each prior conversation turn sent back to the model — long past answers are re-sent on every round otherwise. */
  readonly maxContextTurnChars: number;
  /** Extraction responses are compact JSON, not prose — usually smaller than a chat reply, but a long product list needs headroom. */
  readonly extractionMaxOutputTokens: number;
  readonly rateLimitCompanyPerMinute: number;
  readonly rateLimitUserPerMinute: number;

  /** Max model round-trips per chat() call (a "round" = one provider.complete() call). Bounds both cost and latency of the tool-calling loop. */
  readonly maxToolRounds: number;
  /** Max tool executions across the whole loop, regardless of how many rounds — a model could request several tools in one round. */
  readonly maxToolCallsPerRequest: number;
  /** Per-tool execution timeout. A slow/hanging tool must not hang the whole chat request. */
  readonly toolTimeoutMs: number;
  /** Max prior messages (from the session-only, client-supplied conversation context) sent back to the model — see docs/pampa-ai-architecture.md §Contexto. */
  readonly maxConversationContextMessages: number;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('OPENAI_API_KEY') || undefined;
    this.configured = Boolean(this.apiKey);
    this.creditValueUsd = new Prisma.Decimal(
      config.get<string>('AI_CREDIT_VALUE_USD') || '0.001',
    );
    this.chatMaxOutputTokens = Number(
      config.get<string>('AI_CHAT_MAX_OUTPUT_TOKENS') || 2000,
    );
    this.reasoningEffort = (config.get<string>('AI_REASONING_EFFORT') ||
      'low') as ReasoningEffort;
    const verbosity = config.get<string>('AI_CHAT_VERBOSITY');
    this.chatVerbosity =
      verbosity === 'medium' || verbosity === 'high' ? verbosity : 'low';
    this.maxContextTurnChars = Number(
      config.get<string>('AI_MAX_CONTEXT_TURN_CHARS') || 1200,
    );
    this.extractionMaxOutputTokens = Number(
      config.get<string>('AI_EXTRACTION_MAX_OUTPUT_TOKENS') || 4000,
    );
    this.rateLimitCompanyPerMinute = Number(
      config.get<string>('AI_RATE_LIMIT_COMPANY_PER_MINUTE') || 20,
    );
    this.rateLimitUserPerMinute = Number(
      config.get<string>('AI_RATE_LIMIT_USER_PER_MINUTE') || 6,
    );
    this.maxToolRounds = Number(config.get<string>('AI_MAX_TOOL_ROUNDS') || 5);
    this.maxToolCallsPerRequest = Number(
      config.get<string>('AI_MAX_TOOL_CALLS_PER_REQUEST') || 10,
    );
    this.toolTimeoutMs = Number(
      config.get<string>('AI_TOOL_TIMEOUT_MS') || 8000,
    );
    this.maxConversationContextMessages = Number(
      config.get<string>('AI_MAX_CONVERSATION_CONTEXT_MESSAGES') || 10,
    );
  }

  /** Only OpenAiProvider may call this, and only after checking `configured`. */
  requireApiKey(): string {
    if (!this.apiKey) {
      throw new Error(
        'AiConfigService.requireApiKey() called without OPENAI_API_KEY — caller must check `configured` first.',
      );
    }
    return this.apiKey;
  }
}

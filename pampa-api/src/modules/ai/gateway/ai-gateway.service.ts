import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { RateLimitService } from '../../auth/rate-limit/rate-limit.service';
import { SecurityAuditService } from '../../auth/audit/security-audit.service';
import type { SecurityContext } from '../../auth/types/security-context';
import { AiConfigService } from '../ai.config';
import {
  AiCostLimitExceededError,
  AiDomainError,
  AiProviderError,
  AiProviderNotConfiguredError,
  AiRateLimitedError,
  AiUnclearAudioError,
} from '../ai.errors';
import { AiCreditsService } from '../credits/ai-credits.service';
import { AiPricingService } from '../pricing/ai-pricing.service';
import { OpenAiProvider } from '../provider/openai-provider.service';
import type {
  AiToolCall,
  AiToolDefinition,
} from '../provider/ai-tool.interface';
import type {
  AiMessage,
  AiProvider,
  AiUsage,
} from '../provider/ai-provider.interface';
import {
  AiQuotaService,
  type AiQuotaEstimate,
} from '../quota/ai-quota.service';
import { AiSubscriptionService } from '../subscription/ai-subscription.service';
import { AiToolRegistry } from '../tools/ai-tool-registry';
import { AiUsageRepository } from '../usage/ai-usage.repository';
import { AI_EXTRACTION_SYSTEM_PROMPT } from './ai-extraction-prompt';
import {
  parseExtractionResponse,
  type AiExtractionInput,
  type AiExtractionResult,
} from './ai-extraction.types';
import { AI_SYSTEM_PROMPT } from './ai-system-prompt';
import {
  REPAIR_TRANSCRIPTION_CONTEXT,
  REPAIR_TRANSCRIPTION_KEYWORDS,
  repairIntakePrompt,
} from './repair-intake-prompt';
import {
  parseRepairIntake,
  type RepairIntakeInput,
  type RepairIntakeResult,
} from './repair-intake.types';

const RATE_LIMIT_WINDOW_MS = 60_000;
/** Rough chars->tokens heuristic (~3 chars/token covers Spanish text safely) used only to size the worst-case reservation before calling the provider — never for billing. */
const CHARS_PER_TOKEN_ESTIMATE = 3;
/** Conservative per-round input-token budget for tool results appended to the transcript, since a request may execute tools across multiple rounds — see estimateWorstCase(). Tool outputs are minimized (see docs/pampa-ai-architecture.md §Contexto) so this comfortably bounds them. */
const TOOL_RESULT_TOKEN_BUDGET_PER_ROUND = 400;
/** Worst-case input-token reservation for one image in an extraction request — OpenAI charges a few hundred to ~1500 tokens per image depending on resolution; this is a deliberately generous upper bound for the pre-call quota hold, never for billing (the real cost comes from the provider's actual usage). */
const EXTRACTION_IMAGE_TOKEN_ESTIMATE = 1500;
/** Longest dictation the recorder allows; also the length billed when nobody reports one. */
const MAX_DICTATION_SECONDS = 120;
/** Upper bound of what fits in a two-minute dictation. */
const DICTATION_TOKEN_ESTIMATE = 800;
const REPAIR_VOICE_OPERATION = 'repair_voice_intake';
/** Argument keys a tool handler must never see, even if the model produced them — security context always comes from the authenticated request, never from model-generated arguments (see docs/pampa-ai-architecture.md §Seguridad). */
const FORBIDDEN_TOOL_ARG_KEYS = [
  'company_id',
  'companyId',
  'user_id',
  'userId',
  'company',
  'tenant',
  'tenantId',
  'tenant_id',
];

export interface AiConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** An action PAMPA IA prepared but did NOT execute — the chat UI shows it as a confirm/cancel card. */
export interface AiActionProposal {
  id: string;
  kind: string;
  [key: string]: unknown;
}

export interface AiChatResult {
  reply: string;
  actions: AiActionProposal[];
  usage: {
    creditsUsed: number;
    creditsRemaining: number;
    percentageUsed: number;
  };
}

/**
 * A conversational agent turn (WhatsApp / simulator). There is no logged-in
 * user: the contact is anonymous and the agent's owner company pays the
 * credits. Tools are supplied by the caller (AgentToolRegistry in the agents
 * module), never by AiToolRegistry — agent tools never see a user
 * SecurityContext. See docs/pampa-agents.md.
 */
export interface AgentChatInput {
  ownerCompanyId: string;
  agentId: string;
  /** Rate-limit key for the external contact (phone or simulator id). */
  contactKey: string;
  systemPrompt: string;
  history: AiConversationTurn[];
  message: string;
  tools: AiToolDefinition[];
  executeTool: (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<unknown>;
}

export interface AgentChatResult {
  reply: string;
  toolCallsExecuted: number;
  creditsUsed: number;
}

const AGENT_CONTACT_RATE_LIMIT_PER_MINUTE = 10;
const AGENT_FALLBACK_REPLY =
  'Perdón, no pude responderte bien recién. ¿Me lo repetís con otras palabras?';

class ToolTimeoutError extends Error {}

function zeroUsage(): AiUsage {
  return {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };
}

function sanitizeToolArguments(
  args: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized = { ...args };
  for (const key of FORBIDDEN_TOOL_ARG_KEYS) delete sanitized[key];
  return sanitized;
}

/**
 * The single choke point every future PAMPA IA feature must call through —
 * no controller or ERP module may reach AiProvider or AiToolRegistry
 * directly. Implements the flow from docs/pampa-ai-architecture.md:
 * Auth -> RBAC -> AiGatewayService -> quota check -> cost protection ->
 * provider (tool-calling loop) -> usage recording -> response.
 */
@Injectable()
export class AiGatewayService {
  private readonly logger = new Logger(AiGatewayService.name);

  constructor(
    private readonly config: AiConfigService,
    private readonly subscriptions: AiSubscriptionService,
    private readonly quota: AiQuotaService,
    private readonly pricing: AiPricingService,
    private readonly credits: AiCreditsService,
    private readonly usage: AiUsageRepository,
    private readonly rateLimit: RateLimitService,
    private readonly audit: SecurityAuditService,
    private readonly tools: AiToolRegistry,
    private readonly provider: OpenAiProvider,
  ) {}

  /**
   * PAMPA IA runs on a single provider (OpenAI) for every plan — plans only
   * differ in quota/credits, never in model or provider.
   */
  private modelFor(): string {
    return this.config.generalModel;
  }

  async chat(
    context: SecurityContext,
    message: string,
    conversationContext: AiConversationTurn[] = [],
  ): Promise<AiChatResult> {
    await this.subscriptions.requireEnabled(context.companyId);
    const provider: AiProvider = this.provider;
    if (!this.config.configured) {
      throw new AiProviderNotConfiguredError();
    }

    await this.enforceRateLimit(context);

    const truncatedContext = conversationContext.slice(
      -this.config.maxConversationContextMessages,
    );
    const estimate = this.estimateWorstCase(
      provider,
      message,
      truncatedContext,
    );
    await this.reserveQuota(context, estimate);

    // Static prefix first (tools + system prompt) so the provider's prompt
    // cache can reuse it; the date goes in its own short message right after
    // (it only changes once a day).
    const messages: AiMessage[] = [
      { role: 'system', content: AI_SYSTEM_PROMPT },
      { role: 'system', content: currentDateNote() },
      ...truncatedContext.map((turn): AiMessage => ({
        role: turn.role,
        content: clip(turn.content, this.config.maxContextTurnChars),
      })),
      { role: 'user', content: message },
    ];
    const toolDefinitions = this.tools.toDefinitions(context.permissions);

    const accumulatedUsage = zeroUsage();
    let costAccumulated = new Prisma.Decimal(0);
    let creditsAccumulated = new Prisma.Decimal(0);
    let toolCallsExecuted = 0;
    const actions: AiActionProposal[] = [];
    let finalContent: string | null = null;

    try {
      for (let round = 1; round <= this.config.maxToolRounds; round++) {
        const isLastRound = round === this.config.maxToolRounds;
        const result = await provider.complete({
          messages,
          tools: toolDefinitions,
          // On the last round the model must answer with what it already
          // has — a tool call there would be paid for and never used.
          toolChoice: isLastRound ? 'none' : 'auto',
          maxOutputTokens: this.config.chatMaxOutputTokens,
          cacheKey: `pampa-chat:${context.companyId}`,
          verbosity: this.config.chatVerbosity,
        });

        this.addUsage(accumulatedUsage, result.usage);
        const roundCost = this.pricing.calculate({
          provider: provider.name,
          model: result.model,
          inputTokens: result.usage.inputTokens,
          cachedInputTokens: result.usage.cachedInputTokens,
          outputTokens: result.usage.outputTokens,
        });
        costAccumulated = costAccumulated.add(roundCost);
        creditsAccumulated = creditsAccumulated.add(
          this.credits.toCredits(roundCost),
        );

        if (
          result.finishReason !== 'tool_calls' ||
          result.toolCalls.length === 0
        ) {
          if (!result.content?.trim()) {
            this.logger.warn(
              `PAMPA IA returned an empty reply (finishReason=${result.finishReason}, outputTokens=${result.usage.outputTokens})`,
            );
          }
          finalContent = result.content;
          break;
        }

        messages.push({
          role: 'assistant',
          content: result.content,
          toolCalls: result.toolCalls,
        });

        if (isLastRound) {
          // Out of rounds: don't execute more tools (there's no round left
          // for the model to see the results), answer with what we have.
          finalContent =
            result.content ??
            'No pude completar tu consulta con la información disponible en este momento.';
          break;
        }

        for (const call of result.toolCalls) {
          if (toolCallsExecuted >= this.config.maxToolCallsPerRequest) {
            messages.push(
              this.toolResultMessage(call, {
                error: 'TOOL_CALL_LIMIT_EXCEEDED',
              }),
            );
            continue;
          }
          toolCallsExecuted++;
          const toolContent = await this.executeToolCall(context, call);
          const proposal = this.proposalFrom(call, toolContent);
          if (proposal) actions.push(proposal);
          // The UI gets the full proposal (with ids); the model only needs
          // the human-readable fields to summarize it.
          messages.push(
            this.toolResultMessage(
              call,
              proposal ? forModel(toolContent, proposal) : toolContent,
            ),
          );
        }
      }

      await this.quota.settle(context.companyId, estimate, {
        credits: creditsAccumulated,
        costUsd: costAccumulated,
      });
      await this.usage.record({
        companyId: context.companyId,
        userId: context.userId,
        provider: provider.name,
        model: this.modelFor(),
        operation: 'chat',
        inputTokens: accumulatedUsage.inputTokens,
        cachedInputTokens: accumulatedUsage.cachedInputTokens,
        outputTokens: accumulatedUsage.outputTokens,
        totalTokens: accumulatedUsage.totalTokens,
        estimatedCostUsd: costAccumulated,
        creditsUsed: creditsAccumulated,
        status: 'SUCCESS',
      });
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_REQUEST',
        result: 'SUCCESS',
        metadata: { operation: 'chat', toolCallsExecuted },
      });

      const status = await this.subscriptions.getUsageStatus(context.companyId);
      return {
        reply: finalContent?.trim()
          ? finalContent
          : 'No llegué a armar una respuesta para esta consulta. Probá reformularla o hacerla más específica.',
        actions,
        usage: {
          creditsUsed: Math.round(creditsAccumulated.toNumber() * 100) / 100,
          creditsRemaining: status.remaining,
          percentageUsed: status.percentageUsed,
        },
      };
    } catch (error) {
      // The ledger must reflect what actually happened: if N rounds already
      // produced real, billable usage before a later round failed, that
      // cost is real and gets settled — only a request that never got a
      // single successful provider response releases its full reservation
      // untouched. See docs/pampa-ai-architecture.md §Cost accounting.
      if (costAccumulated.isZero()) {
        await this.quota.release(context.companyId, estimate);
      } else {
        await this.quota.settle(context.companyId, estimate, {
          credits: creditsAccumulated,
          costUsd: costAccumulated,
        });
      }
      await this.usage.record({
        companyId: context.companyId,
        userId: context.userId,
        provider: provider.name,
        model: this.modelFor(),
        operation: 'chat',
        inputTokens: accumulatedUsage.inputTokens,
        cachedInputTokens: accumulatedUsage.cachedInputTokens,
        outputTokens: accumulatedUsage.outputTokens,
        totalTokens: accumulatedUsage.totalTokens,
        estimatedCostUsd: costAccumulated,
        creditsUsed: creditsAccumulated,
        status: 'ERROR',
        errorCode:
          error instanceof AiDomainError
            ? errorCodeOf(error)
            : 'AI_PROVIDER_ERROR',
      });
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_PROVIDER_ERROR',
        result: 'FAILURE',
      });
      if (!(error instanceof AiDomainError)) {
        this.logger.error(
          `Unexpected PAMPA IA failure: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      throw error instanceof AiDomainError ? error : new AiProviderError();
    }
  }

  /**
   * One turn of a conversational agent. Same guarantees as chat(): the owner
   * company's AI subscription must be enabled, quota is reserved for the
   * worst case before the provider call and settled once, usage goes to the
   * ledger (operation 'agent_chat', no user) and every tool call is audited.
   */
  async agentChat(input: AgentChatInput): Promise<AgentChatResult> {
    const companyId = input.ownerCompanyId;
    await this.subscriptions.requireEnabled(companyId);
    const provider: AiProvider = this.provider;
    if (!this.config.configured) {
      throw new AiProviderNotConfiguredError();
    }
    await this.enforceAgentRateLimit(input);

    const history = input.history.slice(
      -this.config.maxConversationContextMessages * 2,
    );
    const estimate = this.estimateWorstCase(
      provider,
      `${input.systemPrompt}${input.message}`,
      history,
    );
    try {
      await this.quota.reserve(companyId, estimate);
    } catch (error) {
      await this.audit.record({
        companyId,
        eventType:
          error instanceof AiCostLimitExceededError
            ? 'AI_COST_LIMIT_EXCEEDED'
            : 'AI_QUOTA_EXCEEDED',
        result: 'BLOCKED',
        metadata: { operation: 'agent_chat', agentId: input.agentId },
      });
      throw error;
    }

    const messages: AiMessage[] = [
      { role: 'system', content: input.systemPrompt },
      { role: 'system', content: currentDateNote() },
      ...history.map((turn): AiMessage => ({
        role: turn.role,
        content: clip(turn.content, this.config.maxContextTurnChars),
      })),
      { role: 'user', content: input.message },
    ];

    const accumulatedUsage = zeroUsage();
    let costAccumulated = new Prisma.Decimal(0);
    let creditsAccumulated = new Prisma.Decimal(0);
    let toolCallsExecuted = 0;
    let finalContent: string | null = null;

    try {
      for (let round = 1; round <= this.config.maxToolRounds; round++) {
        const isLastRound = round === this.config.maxToolRounds;
        const result = await provider.complete({
          messages,
          tools: input.tools,
          toolChoice: isLastRound ? 'none' : 'auto',
          maxOutputTokens: this.config.chatMaxOutputTokens,
          cacheKey: `pampa-agent:${input.agentId}`,
          verbosity: this.config.chatVerbosity,
        });

        this.addUsage(accumulatedUsage, result.usage);
        const roundCost = this.pricing.calculate({
          provider: provider.name,
          model: result.model,
          inputTokens: result.usage.inputTokens,
          cachedInputTokens: result.usage.cachedInputTokens,
          outputTokens: result.usage.outputTokens,
        });
        costAccumulated = costAccumulated.add(roundCost);
        creditsAccumulated = creditsAccumulated.add(
          this.credits.toCredits(roundCost),
        );

        if (
          result.finishReason !== 'tool_calls' ||
          result.toolCalls.length === 0 ||
          isLastRound
        ) {
          finalContent = result.content;
          break;
        }

        messages.push({
          role: 'assistant',
          content: result.content,
          toolCalls: result.toolCalls,
        });
        for (const call of result.toolCalls) {
          if (toolCallsExecuted >= this.config.maxToolCallsPerRequest) {
            messages.push(
              this.toolResultMessage(call, {
                error: 'TOOL_CALL_LIMIT_EXCEEDED',
              }),
            );
            continue;
          }
          toolCallsExecuted++;
          messages.push(
            this.toolResultMessage(
              call,
              await this.executeAgentToolCall(input, call),
            ),
          );
        }
      }

      await this.quota.settle(companyId, estimate, {
        credits: creditsAccumulated,
        costUsd: costAccumulated,
      });
      await this.recordAgentUsage(
        input,
        accumulatedUsage,
        costAccumulated,
        creditsAccumulated,
        'SUCCESS',
      );
      await this.audit.record({
        companyId,
        eventType: 'AI_REQUEST',
        result: 'SUCCESS',
        metadata: {
          operation: 'agent_chat',
          agentId: input.agentId,
          toolCallsExecuted,
        },
      });

      return {
        reply: finalContent?.trim()
          ? finalContent.trim()
          : AGENT_FALLBACK_REPLY,
        toolCallsExecuted,
        creditsUsed: Math.round(creditsAccumulated.toNumber() * 100) / 100,
      };
    } catch (error) {
      if (costAccumulated.isZero()) {
        await this.quota.release(companyId, estimate);
      } else {
        await this.quota.settle(companyId, estimate, {
          credits: creditsAccumulated,
          costUsd: costAccumulated,
        });
      }
      await this.recordAgentUsage(
        input,
        accumulatedUsage,
        costAccumulated,
        creditsAccumulated,
        'ERROR',
        error instanceof AiDomainError
          ? errorCodeOf(error)
          : 'AI_PROVIDER_ERROR',
      );
      await this.audit.record({
        companyId,
        eventType: 'AI_PROVIDER_ERROR',
        result: 'FAILURE',
        metadata: { operation: 'agent_chat', agentId: input.agentId },
      });
      if (!(error instanceof AiDomainError)) {
        this.logger.error(
          `Unexpected agent failure: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      throw error instanceof AiDomainError ? error : new AiProviderError();
    }
  }

  private recordAgentUsage(
    input: AgentChatInput,
    usage: AiUsage,
    cost: Prisma.Decimal,
    credits: Prisma.Decimal,
    status: 'SUCCESS' | 'ERROR',
    errorCode?: string,
  ) {
    return this.usage.record({
      companyId: input.ownerCompanyId,
      provider: this.provider.name,
      model: this.modelFor(),
      operation: 'agent_chat',
      inputTokens: usage.inputTokens,
      cachedInputTokens: usage.cachedInputTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      estimatedCostUsd: cost,
      creditsUsed: credits,
      status,
      errorCode,
    });
  }

  private async enforceAgentRateLimit(input: AgentChatInput) {
    try {
      await this.rateLimit.consume({
        action: 'agent.chat.company',
        key: input.ownerCompanyId,
        limit: this.config.rateLimitCompanyPerMinute,
        windowMs: RATE_LIMIT_WINDOW_MS,
      });
      await this.rateLimit.consume({
        action: 'agent.chat.contact',
        key: `${input.agentId}:${input.contactKey}`,
        limit: AGENT_CONTACT_RATE_LIMIT_PER_MINUTE,
        windowMs: RATE_LIMIT_WINDOW_MS,
      });
    } catch {
      await this.audit.record({
        companyId: input.ownerCompanyId,
        eventType: 'AI_RATE_LIMITED',
        result: 'BLOCKED',
        metadata: { operation: 'agent_chat', agentId: input.agentId },
      });
      throw new AiRateLimitedError();
    }
  }

  /** Same sanitize -> timeout -> audit path as executeToolCall(), with the caller-supplied agent executor instead of AiToolRegistry. */
  private async executeAgentToolCall(
    input: AgentChatInput,
    call: AiToolCall,
  ): Promise<unknown> {
    if (!input.tools.some((tool) => tool.name === call.name)) {
      return { error: 'TOOL_NOT_FOUND' };
    }
    const startedAt = Date.now();
    try {
      const content = await this.withTimeout(
        input.executeTool(call.name, sanitizeToolArguments(call.arguments)),
        this.config.toolTimeoutMs,
      );
      await this.audit.record({
        companyId: input.ownerCompanyId,
        eventType: 'AI_TOOL_CALLED',
        result: 'SUCCESS',
        metadata: {
          tool: call.name,
          agentId: input.agentId,
          durationMs: Date.now() - startedAt,
        },
      });
      return content;
    } catch (error) {
      const errorCode =
        error instanceof ToolTimeoutError ? 'TOOL_TIMEOUT' : 'TOOL_ERROR';
      await this.audit.record({
        companyId: input.ownerCompanyId,
        eventType: 'AI_TOOL_CALLED',
        result: 'FAILURE',
        metadata: {
          tool: call.name,
          agentId: input.agentId,
          errorCode,
          durationMs: Date.now() - startedAt,
        },
      });
      return { error: errorCode };
    }
  }

  /**
   * Carga inteligente de stock: single-shot structured extraction (no tool
   * loop, no conversation history). Same provider as chat(). Quota is
   * checked and reserved before the provider call.
   */
  async extractProducts(
    context: SecurityContext,
    input: AiExtractionInput,
  ): Promise<AiExtractionResult> {
    await this.subscriptions.requireEnabled(context.companyId);
    const provider: AiProvider = this.provider;
    if (!this.config.configured) {
      throw new AiProviderNotConfiguredError();
    }
    await this.enforceExtractionRateLimit(context);

    const messages = this.buildExtractionMessages(input);
    return this.callExtractionProvider(context, provider, messages, input);
  }

  private buildExtractionMessages(input: AiExtractionInput): AiMessage[] {
    const userContent: AiMessage & { role: 'user' } = input.image
      ? {
          role: 'user',
          content: [
            ...(input.text
              ? [{ type: 'text' as const, text: input.text }]
              : []),
            {
              type: 'image' as const,
              mimeType: input.image.mimeType,
              dataBase64: input.image.dataBase64,
            },
          ],
        }
      : { role: 'user', content: input.text ?? '' };

    return [
      { role: 'system', content: AI_EXTRACTION_SYSTEM_PROMPT },
      userContent,
    ];
  }

  private async callExtractionProvider(
    context: SecurityContext,
    provider: AiProvider,
    messages: AiMessage[],
    input: AiExtractionInput,
  ): Promise<AiExtractionResult> {
    const estimate = this.estimateExtractionWorstCase(provider, input);
    await this.reserveQuota(context, estimate);

    let usage = zeroUsage();
    let costUsd = new Prisma.Decimal(0);
    let credits = new Prisma.Decimal(0);
    let resultModel = this.modelFor();

    try {
      const result = await provider.complete({
        messages,
        maxOutputTokens: this.config.extractionMaxOutputTokens,
        responseFormat: 'json',
      });
      usage = result.usage;
      resultModel = result.model;
      costUsd = this.pricing.calculate({
        provider: provider.name,
        model: result.model,
        inputTokens: usage.inputTokens,
        cachedInputTokens: usage.cachedInputTokens,
        outputTokens: usage.outputTokens,
      });
      credits = this.credits.toCredits(costUsd);

      const parsed = parseExtractionResponse(result.content, provider.name);

      await this.quota.settle(context.companyId, estimate, {
        credits,
        costUsd,
      });
      await this.usage.record({
        companyId: context.companyId,
        userId: context.userId,
        provider: provider.name,
        model: resultModel,
        operation: 'stock_extraction',
        inputTokens: usage.inputTokens,
        cachedInputTokens: usage.cachedInputTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
        estimatedCostUsd: costUsd,
        creditsUsed: credits,
        status: 'SUCCESS',
      });
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_REQUEST',
        result: 'SUCCESS',
        metadata: { operation: 'stock_extraction', provider: provider.name },
      });
      return parsed;
    } catch (error) {
      if (costUsd.isZero()) {
        await this.quota.release(context.companyId, estimate);
      } else {
        await this.quota.settle(context.companyId, estimate, {
          credits,
          costUsd,
        });
      }
      await this.usage.record({
        companyId: context.companyId,
        userId: context.userId,
        provider: provider.name,
        model: resultModel,
        operation: 'stock_extraction',
        inputTokens: usage.inputTokens,
        cachedInputTokens: usage.cachedInputTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
        estimatedCostUsd: costUsd,
        creditsUsed: credits,
        status: 'ERROR',
        errorCode:
          error instanceof AiDomainError
            ? errorCodeOf(error)
            : 'AI_PROVIDER_ERROR',
      });
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_PROVIDER_ERROR',
        result: 'FAILURE',
        metadata: { operation: 'stock_extraction', provider: provider.name },
      });
      if (!(error instanceof AiDomainError)) {
        this.logger.error(
          `Unexpected PAMPA IA failure: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      throw error instanceof AiDomainError ? error : new AiProviderError();
    }
  }

  /**
   * Ingreso de equipos por voz: transcribes a dictation and extracts the
   * intake fields. Nothing is created here — the clerk confirms the form. One
   * reservation covers both provider calls; the ledger gets a row per call.
   * The audio and its text are never stored or logged.
   */
  async extractRepairIntake(
    context: SecurityContext,
    input: RepairIntakeInput,
  ): Promise<RepairIntakeResult> {
    await this.subscriptions.requireEnabled(context.companyId);
    if (!this.config.configured) {
      throw new AiProviderNotConfiguredError();
    }
    await this.enforceExtractionRateLimit(context);

    const provider: AiProvider = this.provider;
    const systemPrompt = repairIntakePrompt(input.isApple);
    const maxCost = this.pricing
      .calculateAudio({
        provider: provider.name,
        model: this.config.transcriptionModel,
        seconds: MAX_DICTATION_SECONDS,
      })
      .add(
        this.pricing.estimateMax({
          provider: provider.name,
          model: this.modelFor(),
          estimatedInputTokens:
            Math.ceil(systemPrompt.length / CHARS_PER_TOKEN_ESTIMATE) +
            DICTATION_TOKEN_ESTIMATE,
          maxOutputTokens: this.config.extractionMaxOutputTokens,
        }),
      );
    const estimate: AiQuotaEstimate = {
      credits: this.credits.toCredits(maxCost),
      costUsd: maxCost,
    };
    await this.reserveQuota(context, estimate);

    const ledger: Array<{
      model: string;
      usage: AiUsage;
      cost: Prisma.Decimal;
    }> = [];
    let result: RepairIntakeResult | null = null;
    let failure: unknown = null;
    try {
      const speech = await provider.transcribe({
        audio: input.audio.buffer,
        mimeType: input.audio.mimeType,
        context: REPAIR_TRANSCRIPTION_CONTEXT,
        keywords: REPAIR_TRANSCRIPTION_KEYWORDS,
      });
      ledger.push({
        model: speech.model,
        usage: zeroUsage(),
        cost: this.pricing.calculateAudio({
          provider: provider.name,
          model: speech.model,
          seconds:
            speech.durationSeconds ??
            input.audio.durationSeconds ??
            MAX_DICTATION_SECONDS,
        }),
      });
      if (!speech.text) throw new AiUnclearAudioError();

      const completion = await provider.complete({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'system', content: currentDateNote() },
          { role: 'user', content: speech.text },
        ],
        maxOutputTokens: this.config.extractionMaxOutputTokens,
        responseFormat: 'json',
      });
      ledger.push({
        model: completion.model,
        usage: completion.usage,
        cost: this.pricing.calculate({
          provider: provider.name,
          model: completion.model,
          inputTokens: completion.usage.inputTokens,
          cachedInputTokens: completion.usage.cachedInputTokens,
          outputTokens: completion.usage.outputTokens,
        }),
      });
      result = {
        transcript: speech.text,
        fields: parseRepairIntake(completion.content),
      };
    } catch (error) {
      failure = error;
    }

    if (ledger.length === 0) {
      await this.quota.release(context.companyId, estimate);
    } else {
      const costUsd = ledger.reduce(
        (total, entry) => total.add(entry.cost),
        new Prisma.Decimal(0),
      );
      await this.quota.settle(context.companyId, estimate, {
        credits: this.credits.toCredits(costUsd),
        costUsd,
      });
    }
    for (const entry of ledger) {
      await this.usage.record({
        companyId: context.companyId,
        userId: context.userId,
        provider: provider.name,
        model: entry.model,
        operation: REPAIR_VOICE_OPERATION,
        ...entry.usage,
        estimatedCostUsd: entry.cost,
        creditsUsed: this.credits.toCredits(entry.cost),
        status: 'SUCCESS',
      });
    }
    if (!result) {
      await this.usage.record({
        companyId: context.companyId,
        userId: context.userId,
        provider: provider.name,
        model: ledger.length ? this.modelFor() : this.config.transcriptionModel,
        operation: REPAIR_VOICE_OPERATION,
        status: 'ERROR',
        errorCode:
          failure instanceof AiDomainError
            ? errorCodeOf(failure)
            : 'AI_PROVIDER_ERROR',
      });
    }
    await this.audit.record({
      companyId: context.companyId,
      actorUserId: context.userId,
      sessionId: context.sessionId,
      eventType: result ? 'AI_REQUEST' : 'AI_PROVIDER_ERROR',
      result: result ? 'SUCCESS' : 'FAILURE',
      metadata: { operation: REPAIR_VOICE_OPERATION },
    });
    if (result) return result;
    if (failure instanceof AiDomainError) throw failure;
    this.logger.error(
      `Unexpected PAMPA IA failure: ${failure instanceof Error ? failure.message : String(failure)}`,
    );
    throw new AiProviderError();
  }

  private estimateExtractionWorstCase(
    provider: AiProvider,
    input: AiExtractionInput,
  ): AiQuotaEstimate {
    const textChars =
      (input.text?.length ?? 0) + AI_EXTRACTION_SYSTEM_PROMPT.length;
    const estimatedInputTokens =
      Math.ceil(textChars / CHARS_PER_TOKEN_ESTIMATE) +
      (input.image ? EXTRACTION_IMAGE_TOKEN_ESTIMATE : 0);
    const costUsd = this.pricing.estimateMax({
      provider: provider.name,
      model: this.modelFor(),
      estimatedInputTokens,
      maxOutputTokens: this.config.extractionMaxOutputTokens,
    });
    return { credits: this.credits.toCredits(costUsd), costUsd };
  }

  private async enforceExtractionRateLimit(context: SecurityContext) {
    try {
      await this.rateLimit.consume({
        action: 'ai.extract.company',
        key: context.companyId,
        limit: this.config.rateLimitCompanyPerMinute,
        windowMs: RATE_LIMIT_WINDOW_MS,
      });
      await this.rateLimit.consume({
        action: 'ai.extract.user',
        key: context.userId,
        limit: this.config.rateLimitUserPerMinute,
        windowMs: RATE_LIMIT_WINDOW_MS,
      });
    } catch {
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_RATE_LIMITED',
        result: 'BLOCKED',
      });
      throw new AiRateLimitedError();
    }
  }

  private async enforceRateLimit(context: SecurityContext) {
    try {
      await this.rateLimit.consume({
        action: 'ai.chat.company',
        key: context.companyId,
        limit: this.config.rateLimitCompanyPerMinute,
        windowMs: RATE_LIMIT_WINDOW_MS,
      });
      await this.rateLimit.consume({
        action: 'ai.chat.user',
        key: context.userId,
        limit: this.config.rateLimitUserPerMinute,
        windowMs: RATE_LIMIT_WINDOW_MS,
      });
    } catch {
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_RATE_LIMITED',
        result: 'BLOCKED',
      });
      throw new AiRateLimitedError();
    }
  }

  private async reserveQuota(
    context: SecurityContext,
    estimate: AiQuotaEstimate,
  ) {
    try {
      await this.quota.reserve(context.companyId, estimate);
    } catch (error) {
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType:
          error instanceof AiCostLimitExceededError
            ? 'AI_COST_LIMIT_EXCEEDED'
            : 'AI_QUOTA_EXCEEDED',
        result: 'BLOCKED',
      });
      throw error;
    }
  }

  /**
   * Executes one model-requested tool call. This is the only place a tool
   * handler is ever invoked — see docs/pampa-ai-architecture.md §Seguridad
   * for the mandatory flow. `context` always comes from the authenticated
   * request; `call.arguments` is sanitized (company_id/user_id stripped)
   * before the handler ever sees it, so a model can never redirect a query
   * at another tenant even if it hallucinates those fields.
   */
  private async executeToolCall(
    context: SecurityContext,
    call: AiToolCall,
  ): Promise<unknown> {
    const tool = this.tools.get(call.name);
    if (!tool) {
      return { error: 'TOOL_NOT_FOUND' };
    }

    if (!context.permissions.includes(tool.permission)) {
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_TOOL_PERMISSION_DENIED',
        result: 'BLOCKED',
        metadata: { tool: tool.name },
      });
      return { error: 'PERMISSION_DENIED' };
    }

    const sanitizedArgs = sanitizeToolArguments(call.arguments);
    const startedAt = Date.now();
    try {
      const content = await this.withTimeout(
        tool.handler(sanitizedArgs, context),
        tool.timeoutMs ?? this.config.toolTimeoutMs,
      );
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_TOOL_CALLED',
        result: 'SUCCESS',
        metadata: { tool: tool.name, durationMs: Date.now() - startedAt },
      });
      return content;
    } catch (error) {
      const errorCode =
        error instanceof ToolTimeoutError ? 'TOOL_TIMEOUT' : 'TOOL_ERROR';
      await this.audit.record({
        companyId: context.companyId,
        actorUserId: context.userId,
        sessionId: context.sessionId,
        eventType: 'AI_TOOL_CALLED',
        result: 'FAILURE',
        metadata: {
          tool: tool.name,
          errorCode,
          durationMs: Date.now() - startedAt,
        },
      });
      return { error: errorCode };
    }
  }

  private withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new ToolTimeoutError()), timeoutMs);
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error: unknown) => {
          clearTimeout(timer);
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
  }

  /** Only a tool declaring `proposesAction` can put an action card in front of the user — any other tool's output is never surfaced as one, whatever the model or the data contains. */
  private proposalFrom(
    call: AiToolCall,
    content: unknown,
  ): AiActionProposal | null {
    if (this.tools.get(call.name)?.proposesAction !== true) return null;
    if (typeof content !== 'object' || content === null) return null;
    const proposal = (content as { proposal?: unknown }).proposal;
    if (
      typeof proposal !== 'object' ||
      proposal === null ||
      typeof (proposal as AiActionProposal).id !== 'string' ||
      typeof (proposal as AiActionProposal).kind !== 'string'
    ) {
      return null;
    }
    return proposal as AiActionProposal;
  }

  private toolResultMessage(call: AiToolCall, content: unknown): AiMessage {
    return { role: 'tool', toolCallId: call.id, name: call.name, content };
  }

  private addUsage(target: AiUsage, delta: AiUsage) {
    target.inputTokens += delta.inputTokens;
    target.cachedInputTokens += delta.cachedInputTokens;
    target.outputTokens += delta.outputTokens;
    target.totalTokens += delta.totalTokens;
  }

  private estimateWorstCase(
    provider: AiProvider,
    message: string,
    context: AiConversationTurn[],
  ): AiQuotaEstimate {
    const contextChars = context.reduce(
      (sum, turn) => sum + turn.content.length,
      0,
    );
    const baseInputTokens = Math.ceil(
      (message.length + contextChars) / CHARS_PER_TOKEN_ESTIMATE,
    );
    const estimatedInputTokens =
      baseInputTokens +
      TOOL_RESULT_TOKEN_BUDGET_PER_ROUND * this.config.maxToolRounds;
    const maxOutputTokens =
      this.config.chatMaxOutputTokens * this.config.maxToolRounds;

    const costUsd = this.pricing.estimateMax({
      provider: provider.name,
      model: this.modelFor(),
      estimatedInputTokens,
      maxOutputTokens,
    });
    return { credits: this.credits.toCredits(costUsd), costUsd };
  }
}

const DATE_FORMATTER = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

/** Lets the model resolve "hoy", "este mes", "la semana pasada" without asking (and without an extra round). */
function currentDateNote(now = new Date()): string {
  return `Fecha actual: ${DATE_FORMATTER.format(now)}.`;
}

function clip(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars)}…`;
}

/** Tool output as the model sees it: the proposal without internal ids (UUIDs cost tokens and the model never uses them). */
function forModel(content: unknown, proposal: AiActionProposal): unknown {
  const slim: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(proposal)) {
    if (key === 'id' || /Id$/.test(key)) continue;
    slim[key] = value;
  }
  return { ...(content as Record<string, unknown>), proposal: slim };
}

function errorCodeOf(error: AiDomainError): string {
  const response = error.getResponse();
  if (typeof response === 'object' && response !== null && 'code' in response) {
    return String(response.code);
  }
  return 'AI_PROVIDER_ERROR';
}

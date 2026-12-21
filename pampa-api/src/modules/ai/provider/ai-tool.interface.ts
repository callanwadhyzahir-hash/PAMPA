/**
 * Provider-agnostic tool-calling types. AiGatewayService and AiToolRegistry
 * only ever see these shapes — never an OpenAI `ChatCompletionTool` or
 * `ChatCompletionMessageToolCall`. Each AiProvider implementation is
 * responsible for translating to/from its SDK's native format (see
 * OpenAiProvider) so adding Gemini later never touches tool definitions,
 * AiToolRegistry, or any tool handler.
 */

/** A JSON-Schema-subset description of a tool's arguments: scalars and enums, plus arrays of objects for list arguments (e.g. the lines of an order). */
export interface AiToolPropertySchema {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: readonly string[];
  /** For type 'array'. */
  items?: AiToolPropertySchema;
  /** For type 'object'. */
  properties?: Record<string, AiToolPropertySchema>;
  required?: readonly string[];
}

export interface AiToolInputSchema {
  type: 'object';
  properties: Record<string, AiToolPropertySchema>;
  required?: readonly string[];
}

export interface AiToolDefinition {
  name: string;
  description: string;
  inputSchema: AiToolInputSchema;
}

/** A tool invocation the model requested. `arguments` is whatever the model produced — untrusted until validated by the tool's own handler. */
export interface AiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  /**
   * Provider-private data that must be echoed back verbatim alongside this
   * exact call on the next turn — e.g. Gemini's thoughtSignature, required
   * on the follow-up request or the API rejects it (INVALID_ARGUMENT).
   * Opaque to AiGatewayService and every tool handler; only the AiProvider
   * that produced it ever reads it back.
   */
  providerMetadata?: unknown;
}

/** The outcome of executing one AiToolCall, fed back to the model as a `tool` message. `content` must already be minimal/serializable — see docs/pampa-ai-architecture.md §Contexto. */
export interface AiToolResult {
  toolCallId: string;
  name: string;
  content: unknown;
  isError?: boolean;
}

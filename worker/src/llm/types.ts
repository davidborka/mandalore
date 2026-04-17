import type { ModelProvider, TransportMode } from '@mandalore/shared';

/**
 * Shape of a single LLM request flowing through the router.
 *
 * The router is "format-agnostic" at the edges — it takes either a simple
 * prompt or a chat transcript, and the transport-specific client
 * (LiteLLM / Claude CLI / Routine) adapts it to whatever its API expects.
 */
export type LlmRole = 'system' | 'user' | 'assistant';

export interface LlmMessage {
  role: LlmRole;
  content: string;
}

export interface LlmRequest {
  /** Optional model hint. Router may override based on capability/escalation. */
  model?: string;
  /** System prompt; appended to the chat transcript as role=system. */
  system?: string;
  /** Chat transcript. If omitted, caller must supply `prompt`. */
  messages?: LlmMessage[];
  /** Shorthand for a single user turn. Ignored if `messages` is set. */
  prompt?: string;
  /** Max output tokens. Defaults per-provider, usually 4096. */
  maxTokens?: number;
  /** Sampling temperature. Default 0.2 for code tasks. */
  temperature?: number;
  /** Soft timeout (ms) enforced by the client. */
  timeoutMs?: number;
  /** Identifier to attach to audit log entries about this call. */
  correlationId?: string;
  /** Callback invoked as text streams in (optional; not all clients stream). */
  onToken?: (chunk: string) => void;
}

export interface LlmUsage {
  tokensIn: number;
  tokensOut: number;
  /** Estimated USD cost — on subscription transports this is usually 0. */
  costUsd: number;
  /** Wall-clock duration of the call. */
  durationMs: number;
}

export interface LlmResponse {
  model: string;
  provider: ModelProvider;
  transportMode: TransportMode;
  text: string;
  usage: LlmUsage;
  /** Provider-specific debug metadata; never include secrets. */
  meta?: Record<string, unknown>;
}

/**
 * Interface every LLM client implements. The router picks one at call-time.
 */
export interface LlmClient {
  provider: ModelProvider;
  transportMode: TransportMode;
  /** Human-friendly name used in logs. */
  name: string;
  /** Does this client claim to support the given model id? */
  supports(model: string): boolean;
  /** Invoke the model. Throws on hard failure; returns on soft failures with empty text + meta. */
  invoke(model: string, req: LlmRequest): Promise<LlmResponse>;
}

/**
 * Router decision — which client + model to use, and why.
 */
export interface RoutedCall {
  model: string;
  client: LlmClient;
  escalationLevel: number;
  reason: string;
}

/**
 * Exception type raised when NO client in the escalation chain accepted the
 * request. The executor turns this into an ESCALATE outcome.
 */
export class RoutingExhausted extends Error {
  readonly tried: string[];
  constructor(tried: string[], cause?: unknown) {
    super(`Routing exhausted; tried: ${tried.join(' → ')}`);
    this.name = 'RoutingExhausted';
    this.tried = tried;
    if (cause) (this as unknown as { cause?: unknown }).cause = cause;
  }
}

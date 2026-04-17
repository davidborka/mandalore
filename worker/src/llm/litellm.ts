import { ModelProvider, TransportMode } from '@mandalore/shared';
import { LITELLM_URL } from '../config.js';
import { log } from '../log.js';
import type { LlmClient, LlmMessage, LlmRequest, LlmResponse } from './types.js';

/**
 * LiteLLM client — talks to the OpenAI-compatible proxy at LITELLM_URL.
 *
 * We use this for ALL non-Claude models: local Ollama (default path), optional
 * hosted providers (OpenAI/etc). Claude NEVER goes through LiteLLM — it goes
 * through the Claude Code CLI wrapper so we use the Max subscription
 * (see ADR-001).
 *
 * The endpoint is OpenAI-compatible, so we speak /v1/chat/completions.
 */

const LOCAL_MODELS = new Set([
  'qwen3-coder-next',
  'qwen2.5-coder:32b',
  'codestral:25.12',
  'deepseek-r1:14b',
  'deepseek-r1:32b',
  'llama3.3:70b',
]);

interface OaiChatRequest {
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
}

interface OaiChatResponse {
  id?: string;
  model?: string;
  choices: Array<{
    index: number;
    message: { role: string; content: string };
    finish_reason?: string;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

function toOaiMessages(req: LlmRequest): LlmMessage[] {
  const msgs: LlmMessage[] = [];
  if (req.system) msgs.push({ role: 'system', content: req.system });
  if (req.messages?.length) {
    msgs.push(...req.messages);
  } else if (req.prompt) {
    msgs.push({ role: 'user', content: req.prompt });
  }
  if (!msgs.length) {
    throw new Error('LiteLLM client: request has no messages and no prompt');
  }
  return msgs;
}

export class LiteLlmClient implements LlmClient {
  readonly provider = ModelProvider.litellm_proxy;
  readonly transportMode = TransportMode.local;
  readonly name = 'litellm';

  constructor(private readonly baseUrl: string = LITELLM_URL) {}

  supports(model: string): boolean {
    // Anything starting with claude-* is NOT ours (goes through Claude CLI).
    if (model.startsWith('claude-')) return false;
    // Known local models or any ollama/ prefix we'll pass through.
    return LOCAL_MODELS.has(model) || model.startsWith('ollama/') || model.includes('-coder') || model.includes('codestral');
  }

  async invoke(model: string, req: LlmRequest): Promise<LlmResponse> {
    const body: OaiChatRequest = {
      model,
      messages: toOaiMessages(req),
      temperature: req.temperature ?? 0.2,
      max_tokens: req.maxTokens ?? 4096,
      stream: false,
    };

    const startedAt = Date.now();
    const controller = new AbortController();
    const timeoutMs = req.timeoutMs ?? 300_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      log.error({ err, baseUrl: this.baseUrl, model }, 'litellm.fetch_failed');
      throw err;
    }
    clearTimeout(timer);

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const msg = `LiteLLM ${res.status} ${res.statusText}: ${text.slice(0, 500)}`;
      log.error({ status: res.status, model, msg }, 'litellm.non_ok');
      throw new Error(msg);
    }

    const data = (await res.json()) as OaiChatResponse;
    const choice = data.choices?.[0];
    const text = choice?.message?.content ?? '';
    const tokensIn = data.usage?.prompt_tokens ?? 0;
    const tokensOut = data.usage?.completion_tokens ?? 0;

    return {
      model: data.model ?? model,
      provider: this.provider,
      transportMode: this.transportMode,
      text,
      usage: {
        tokensIn,
        tokensOut,
        costUsd: 0, // local Ollama = electricity only, tracked separately if desired
        durationMs: Date.now() - startedAt,
      },
      meta: {
        finishReason: choice?.finish_reason,
        responseId: data.id,
      },
    };
  }
}

/** Lazy singleton. */
let singleton: LiteLlmClient | null = null;
export function getLiteLlmClient(): LiteLlmClient {
  if (!singleton) singleton = new LiteLlmClient();
  return singleton;
}

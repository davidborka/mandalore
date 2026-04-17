import { ModelProvider, TransportMode } from '@mandalore/shared';
import { DEFAULT_LOCAL_MODEL, ESCALATION_CHAIN } from '../config.js';
import { log } from '../log.js';
import { audit } from '../audit/logger.js';
import { getLiteLlmClient } from './litellm.js';
import { getClaudeCliClient } from './claude-cli.js';
import {
  RoutingExhausted,
  type LlmClient,
  type LlmRequest,
  type LlmResponse,
  type RoutedCall,
} from './types.js';

/**
 * LLM Router — the single gateway every agent call goes through.
 *
 * Responsibilities (see ARCHITECTURE.md §5 and ADR-001/004):
 *   1. Pick a local model by default (ADR-004: local-first, never pay-per-token for Claude).
 *   2. On failure or when the caller demands escalation, walk the escalation
 *      chain: local → claude-sonnet-4-6 → claude-opus-4-6. Never degrade
 *      quality to save cost — we go UP the chain, not down.
 *   3. Emit an `escalation` audit log entry every time we hop.
 *   4. When every option has been tried, throw `RoutingExhausted` — the
 *      executor will turn this into an ESCALATE-to-human outcome.
 *
 * Claude NEVER goes through LiteLLM — it goes through the Claude Code CLI
 * headless wrapper (ADR-001, Max subscription only).
 *
 * The router is intentionally transport-opinionated and thin: callers don't
 * pick providers, they pick *intent* (primary model + whether escalation is
 * allowed). Everything else is a function of model id + available client.
 */

export interface RouteOptions {
  /**
   * Preferred first-hop model. Defaults to `DEFAULT_LOCAL_MODEL` (qwen3-coder).
   * Callers like the planner may request `claude-sonnet-4-6` directly when
   * they know the task is too complex for the local model up-front.
   */
  primaryModel?: string;
  /**
   * Escalation chain override. Defaults to `ESCALATION_CHAIN` from config.
   * Set to `[]` for calls that MUST run on the primary model (e.g. simplicity
   * gate, cheap scoring) without silent escalation.
   */
  escalationChain?: string[];
  /** Allow the router to walk up the chain on errors. Default: true. */
  allowEscalation?: boolean;
  /** Audit context — attached to escalation log entries. */
  runId?: string;
  taskId?: string;
  projectId?: string;
  /** Human-readable reason for the call, used in audit entries. */
  reason?: string;
}

/**
 * Given a model id, find the client that supports it. Order is deterministic:
 * the Claude CLI wins on `claude-*` even if LiteLLM somehow claimed support.
 */
export function clientForModel(model: string): LlmClient {
  const claude = getClaudeCliClient();
  if (claude.supports(model)) return claude;
  const lite = getLiteLlmClient();
  if (lite.supports(model)) return lite;
  throw new Error(`No LLM client supports model "${model}". ` +
    `Known: claude-* (CLI), ollama/*, qwen*-coder, codestral, ${model}`);
}

/**
 * Decide the *initial* route for a request. This is separated from `invoke`
 * so that callers can log / surface the decision before the call actually
 * happens (the Live Run Viewer uses this).
 */
export function decideRoute(opts: RouteOptions = {}): RoutedCall {
  const primary = opts.primaryModel ?? DEFAULT_LOCAL_MODEL;
  const client = clientForModel(primary);
  return {
    model: primary,
    client,
    escalationLevel: 0,
    reason: opts.reason ?? 'initial',
  };
}

/**
 * Walk the escalation chain. Returns a list of planned `RoutedCall`s that
 * starts with the primary model and then one entry per chain step. The
 * caller invokes them in order, stopping at the first success.
 */
export function planRoutes(opts: RouteOptions = {}): RoutedCall[] {
  const out: RoutedCall[] = [decideRoute(opts)];
  if (opts.allowEscalation === false) return out;
  const chain = opts.escalationChain ?? ESCALATION_CHAIN;
  let level = 1;
  for (const model of chain) {
    if (model === out[0].model) continue; // don't re-try the same model
    let client: LlmClient;
    try {
      client = clientForModel(model);
    } catch (err) {
      log.warn({ err, model }, 'router.skip_unsupported_escalation_model');
      continue;
    }
    out.push({
      model,
      client,
      escalationLevel: level++,
      reason: `escalation_level_${level - 1}`,
    });
  }
  return out;
}

/**
 * High-level router entrypoint: invoke with escalation.
 *
 * The caller provides the prompt and some routing context. We pick the
 * client, call it, and on hard failure (thrown error) try the next model
 * in the chain — writing an `escalation` audit entry each hop. If we
 * exhaust the chain we throw `RoutingExhausted` so the executor can
 * convert this to an ESCALATE-to-human outcome.
 *
 * "Soft" failures (the call returned but the response was empty / wrong
 * shape) are NOT re-routed here — that's the gate pipeline's job, not the
 * router's. The router only cares about transport-level failures.
 */
export async function route(
  req: LlmRequest,
  opts: RouteOptions = {},
): Promise<LlmResponse> {
  const plan = planRoutes(opts);
  const tried: string[] = [];
  let lastErr: unknown;

  for (let i = 0; i < plan.length; i++) {
    const step = plan[i];
    tried.push(step.model);
    const startedAt = Date.now();

    log.debug(
      {
        model: step.model,
        client: step.client.name,
        level: step.escalationLevel,
        runId: opts.runId,
      },
      'router.invoke',
    );

    try {
      const resp = await step.client.invoke(step.model, req);
      if (step.escalationLevel > 0) {
        // Successful escalation — audit the last hop.
        const prev = plan[i - 1]?.model ?? 'unknown';
        await audit
          .escalation({
            runId: opts.runId,
            taskId: opts.taskId,
            projectId: opts.projectId,
            fromModel: prev,
            toModel: step.model,
            reason: opts.reason ?? 'transport_error',
          })
          .catch((err) =>
            log.error({ err }, 'router.audit_escalation_failed'),
          );
      }
      return resp;
    } catch (err) {
      lastErr = err;
      const durationMs = Date.now() - startedAt;
      log.warn(
        {
          err,
          model: step.model,
          client: step.client.name,
          durationMs,
          runId: opts.runId,
          taskId: opts.taskId,
        },
        'router.step_failed',
      );
      // Continue to next step. If this was the last one, the loop exits
      // and we throw RoutingExhausted below.
    }
  }

  log.error({ tried, runId: opts.runId, taskId: opts.taskId }, 'router.exhausted');
  throw new RoutingExhausted(tried, lastErr);
}

/**
 * Utility: list known models per provider. Used by Settings page + `/models`
 * debug endpoint. Intentionally shallow — the frontend should treat the list
 * as hints, not a whitelist.
 */
export function knownModels(): Array<{
  model: string;
  provider: ModelProvider;
  transportMode: TransportMode;
}> {
  return [
    { model: 'qwen3-coder-next', provider: ModelProvider.litellm_proxy, transportMode: TransportMode.local },
    { model: 'qwen2.5-coder:32b', provider: ModelProvider.litellm_proxy, transportMode: TransportMode.local },
    { model: 'codestral:25.12', provider: ModelProvider.litellm_proxy, transportMode: TransportMode.local },
    { model: 'deepseek-r1:32b', provider: ModelProvider.litellm_proxy, transportMode: TransportMode.local },
    { model: 'claude-sonnet-4-6', provider: ModelProvider.claude_code_cli, transportMode: TransportMode.subscription },
    { model: 'claude-opus-4-6', provider: ModelProvider.claude_code_cli, transportMode: TransportMode.subscription },
    { model: 'claude-haiku-4-5-20251001', provider: ModelProvider.claude_code_cli, transportMode: TransportMode.subscription },
  ];
}

import { resolve } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';

/**
 * Runtime configuration for the worker. Values come from environment
 * variables (usually populated by .env.mandalore via `dotenv` in index.ts)
 * with sensible local-first defaults.
 */

const here = new URL('.', import.meta.url).pathname;
const repoRoot = resolve(here, '../../');

/** Root of all persistent factory data: SQLite DB, wiki, artifacts, worktrees. */
export const STORAGE_ROOT = resolve(
  process.env.MANDALORE_STORAGE_ROOT ?? resolve(repoRoot, 'storage'),
);

/** Absolute path to the SQLite database file. */
export const DB_PATH = resolve(
  process.env.MANDALORE_DB_PATH ?? resolve(STORAGE_ROOT, 'mandalore.sqlite'),
);

/** Where the factory stores cloned project repos + worktrees. */
export const PROJECTS_ROOT = resolve(
  process.env.MANDALORE_PROJECTS_ROOT ?? resolve(repoRoot, 'projects'),
);

/** Root of the LLM wiki (markdown-on-disk). */
export const WIKI_ROOT = resolve(
  process.env.MANDALORE_WIKI_ROOT ?? resolve(repoRoot, 'wiki'),
);

/** Root of the secret vault marker files (actual secrets live in OS keychain). */
export const SECRETS_ROOT = resolve(
  process.env.MANDALORE_SECRETS_ROOT ?? resolve(repoRoot, 'secrets'),
);

/** HTTP/WebSocket port the worker serves on. */
export const WORKER_PORT = Number(process.env.MANDALORE_WORKER_PORT ?? 3200);

/** LiteLLM proxy URL (Ollama-facing; Claude goes through claude-code CLI). */
export const LITELLM_URL =
  process.env.MANDALORE_LITELLM_URL ?? 'http://localhost:4000';

/** Redis URL for BullMQ / rate-limiting / pub-sub. */
export const REDIS_URL =
  process.env.MANDALORE_REDIS_URL ?? 'redis://localhost:6379';

/** Inngest event-driven durable workflow endpoint. */
export const INNGEST_URL =
  process.env.MANDALORE_INNGEST_URL ?? 'http://localhost:8288';

/**
 * Parallelism ceiling. The default matches the architecture doc: 2 concurrent
 * worktrees comfortably fit on a 64 GB / RTX 5080 box, 3 is possible with
 * care. We never go above 3 by design (see ARCHITECTURE.md §10).
 */
export const MAX_PARALLEL_WORKERS = Math.min(
  3,
  Math.max(1, Number(process.env.MANDALORE_MAX_PARALLEL_WORKERS ?? 2)),
);

/**
 * Transport mode for Claude. Always "subscription" for the Max plan — we
 * do NOT support API-key billing by design (see ADR-001).
 */
export const CLAUDE_TRANSPORT = 'subscription' as const;

/** Default model for the local-first router. */
export const DEFAULT_LOCAL_MODEL =
  process.env.MANDALORE_DEFAULT_LOCAL_MODEL ?? 'qwen3-coder-next';

/**
 * Escalation chain: models the router tries in order when the local model
 * fails a gate or is deemed too-complex for a task. All Claude models here
 * are invoked via the Claude Code CLI headless mode (Max subscription auth).
 */
export const ESCALATION_CHAIN = (
  process.env.MANDALORE_ESCALATION_CHAIN ??
  'claude-sonnet-4-6,claude-opus-4-6'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

/** Ensure the storage directories exist on boot. */
export function ensureStorageLayout(): void {
  for (const dir of [STORAGE_ROOT, PROJECTS_ROOT, WIKI_ROOT, SECRETS_ROOT]) {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }
}

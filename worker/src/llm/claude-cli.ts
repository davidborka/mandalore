import { spawn } from 'node:child_process';
import { ModelProvider, TransportMode } from '@mandalore/shared';
import { log } from '../log.js';
import type { LlmClient, LlmRequest, LlmResponse } from './types.js';

/**
 * Claude Code CLI client (headless mode).
 *
 * We shell out to `claude -p --output-format stream-json` to run against the
 * operator's **Max subscription**. This is the ONLY Claude transport Mandalore
 * supports by design (ADR-001: no pay-per-token API keys).
 *
 * The CLI is expected to be pre-authenticated via `claude login` on the host.
 * We never forward an ANTHROPIC_API_KEY — if one is present in env, we strip
 * it from the child's environment to prevent accidental billing.
 *
 * Model selection: we pass `--model <id>` (e.g. `claude-sonnet-4-6`).
 * The CLI handles request shape; we send our prompt on stdin.
 *
 * NOTE: `--output-format stream-json` gives us structured events. We collect
 * text chunks as they arrive so callers can stream if they want.
 */

interface CliEnv {
  [key: string]: string | undefined;
}

const STRIPPED_KEYS = [
  'ANTHROPIC_API_KEY',
  'CLAUDE_API_KEY',
];

function sanitizedEnv(): CliEnv {
  const out: CliEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (STRIPPED_KEYS.includes(k)) continue;
    out[k] = v;
  }
  return out;
}

function buildPrompt(req: LlmRequest): { system?: string; user: string } {
  if (req.prompt && !req.messages?.length) {
    return { system: req.system, user: req.prompt };
  }
  if (!req.messages?.length) {
    throw new Error('Claude CLI client: request has neither prompt nor messages');
  }
  // Join transcript; the CLI's -p flag takes a single user prompt, but we can
  // prefix with prior turns as labeled blocks for the model to see.
  const systemParts: string[] = [];
  if (req.system) systemParts.push(req.system);
  const userParts: string[] = [];
  for (const m of req.messages) {
    if (m.role === 'system') {
      systemParts.push(m.content);
    } else if (m.role === 'user') {
      userParts.push(`User:\n${m.content}`);
    } else {
      userParts.push(`Assistant:\n${m.content}`);
    }
  }
  return {
    system: systemParts.length ? systemParts.join('\n\n') : undefined,
    user: userParts.join('\n\n'),
  };
}

export interface ClaudeCliOptions {
  /** Path to the `claude` binary. Defaults to looking it up on PATH. */
  binary?: string;
  /** Working directory for the CLI call. */
  cwd?: string;
}

export class ClaudeCliClient implements LlmClient {
  readonly provider = ModelProvider.claude_code_cli;
  readonly transportMode = TransportMode.subscription;
  readonly name = 'claude-cli';

  constructor(private readonly opts: ClaudeCliOptions = {}) {}

  supports(model: string): boolean {
    return model.startsWith('claude-');
  }

  async invoke(model: string, req: LlmRequest): Promise<LlmResponse> {
    const { system, user } = buildPrompt(req);
    const binary = this.opts.binary ?? 'claude';
    const args = ['-p', '--output-format', 'stream-json', '--model', model];
    if (system) {
      args.push('--append-system-prompt', system);
    }

    const startedAt = Date.now();
    const env = sanitizedEnv();
    const timeoutMs = req.timeoutMs ?? 600_000; // 10 min default

    return new Promise<LlmResponse>((resolve, reject) => {
      const child = spawn(binary, args, {
        cwd: this.opts.cwd,
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';
      let textAcc = '';
      let tokensIn = 0;
      let tokensOut = 0;
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          child.kill('SIGTERM');
        } catch {
          /* ignore */
        }
        reject(new Error(`claude-cli timeout after ${timeoutMs}ms`));
      }, timeoutMs);

      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');

      child.stdout.on('data', (chunk: string) => {
        stdout += chunk;
        // stream-json emits one JSON object per line
        let lineBreak: number;
        while ((lineBreak = stdout.indexOf('\n')) !== -1) {
          const line = stdout.slice(0, lineBreak).trim();
          stdout = stdout.slice(lineBreak + 1);
          if (!line) continue;
          try {
            const evt = JSON.parse(line) as {
              type?: string;
              delta?: { text?: string };
              usage?: { input_tokens?: number; output_tokens?: number };
              text?: string;
            };
            if (evt.type === 'content_block_delta' && evt.delta?.text) {
              textAcc += evt.delta.text;
              req.onToken?.(evt.delta.text);
            } else if (evt.type === 'text' && evt.text) {
              textAcc += evt.text;
              req.onToken?.(evt.text);
            } else if (evt.type === 'message_complete' || evt.type === 'usage') {
              if (evt.usage?.input_tokens != null) tokensIn = evt.usage.input_tokens;
              if (evt.usage?.output_tokens != null) tokensOut = evt.usage.output_tokens;
            }
          } catch {
            // Not JSON — treat as plaintext fallback.
            textAcc += line;
            req.onToken?.(line);
          }
        }
      });

      child.stderr.on('data', (chunk: string) => {
        stderr += chunk;
      });

      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code !== 0) {
          log.error({ code, stderr: stderr.slice(0, 500), model }, 'claude-cli.non_zero_exit');
          reject(new Error(`claude-cli exit ${code}: ${stderr.slice(0, 400)}`));
          return;
        }
        // Flush any unterminated JSON/text left in stdout buffer.
        if (stdout.trim()) {
          textAcc += stdout;
          stdout = '';
        }
        resolve({
          model,
          provider: this.provider,
          transportMode: this.transportMode,
          text: textAcc,
          usage: {
            tokensIn,
            tokensOut,
            costUsd: 0, // Max subscription → flat rate, no per-call cost
            durationMs: Date.now() - startedAt,
          },
          meta: {
            stderrHead: stderr.slice(0, 400),
          },
        });
      });

      // Send the user turn on stdin and close.
      child.stdin.write(user);
      child.stdin.end();
    });
  }
}

let singleton: ClaudeCliClient | null = null;
export function getClaudeCliClient(): ClaudeCliClient {
  if (!singleton) singleton = new ClaudeCliClient();
  return singleton;
}

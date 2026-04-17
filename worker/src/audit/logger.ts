import { auditLog, type NewAuditLog } from '@mandalore/shared';
import { db } from '../db/client.js';
import { log } from '../log.js';
import { IdPrefix, newId } from '../ids.js';

/**
 * The audit log is the factory's security-critical diary. Every agent tool
 * call, every blocked action, every secret access, every escalation — all
 * land here with enough context for a weekly review or an incident
 * investigation.
 *
 * Design rules (see wiki/global/decisions/003 and ARCHITECTURE.md §12):
 *   - Append-only from the caller's perspective. No update/delete helpers.
 *   - `blocked: true` rows are never silently retried — they're evidence.
 *   - Values of secrets NEVER appear in `details`. Callers must pass
 *     redacted summaries (e.g. "prefix=ghp_***" or the key *name*, not value).
 */

export type AuditEvent = Omit<NewAuditLog, 'id' | 'timestamp'> & {
  /**
   * Structured `details` payload. Keep it small (< 4 KB) and free of secrets.
   * Examples:
   *   { tool: 'Write', path: 'src/foo.ts', bytes: 1234 }
   *   { cmd: 'git push', exitCode: 0 }
   */
  details?: Record<string, unknown>;
};

export async function writeAudit(event: AuditEvent): Promise<string> {
  const id = newId(IdPrefix.audit);
  const row: NewAuditLog = {
    id,
    eventType: event.eventType,
    runId: event.runId ?? null,
    taskId: event.taskId ?? null,
    projectId: event.projectId ?? null,
    actor: event.actor,
    model: event.model ?? null,
    details: (event.details ?? null) as NewAuditLog['details'],
    blocked: event.blocked ?? false,
    blockReason: event.blockReason ?? null,
  };

  try {
    db.insert(auditLog).values(row).run();
  } catch (err) {
    // Audit log failure is itself a security event — but we must not recurse.
    // Emit to the structured logger so at minimum it shows up in storage/logs/.
    log.error(
      { err, eventType: event.eventType, actor: event.actor },
      'audit.write_failed',
    );
    throw err;
  }

  if (event.blocked) {
    log.warn(
      { id, eventType: event.eventType, reason: event.blockReason },
      'audit.blocked_event',
    );
  } else {
    log.debug({ id, eventType: event.eventType }, 'audit.wrote');
  }

  return id;
}

/**
 * Convenience helpers for the most common event types. Each one is just a
 * thin wrapper so call sites read more clearly.
 */

export const audit = {
  toolCall(params: {
    runId?: string;
    taskId?: string;
    projectId?: string;
    model: string;
    tool: string;
    details?: Record<string, unknown>;
  }) {
    return writeAudit({
      eventType: 'agent_tool_call',
      actor: 'agent',
      runId: params.runId,
      taskId: params.taskId,
      projectId: params.projectId,
      model: params.model,
      details: { tool: params.tool, ...params.details },
    });
  },

  bash(params: {
    runId?: string;
    taskId?: string;
    projectId?: string;
    model: string;
    cmd: string;
    cwd?: string;
    exitCode?: number;
  }) {
    return writeAudit({
      eventType: 'agent_bash_command',
      actor: 'agent',
      runId: params.runId,
      taskId: params.taskId,
      projectId: params.projectId,
      model: params.model,
      details: { cmd: params.cmd, cwd: params.cwd, exitCode: params.exitCode },
    });
  },

  fileWrite(params: {
    runId?: string;
    taskId?: string;
    projectId?: string;
    model: string;
    path: string;
    bytes: number;
  }) {
    return writeAudit({
      eventType: 'agent_file_write',
      actor: 'agent',
      runId: params.runId,
      taskId: params.taskId,
      projectId: params.projectId,
      model: params.model,
      details: { path: params.path, bytes: params.bytes },
    });
  },

  blocked(params: {
    runId?: string;
    taskId?: string;
    projectId?: string;
    model?: string;
    reason: string;
    details?: Record<string, unknown>;
  }) {
    return writeAudit({
      eventType: 'agent_blocked',
      actor: 'system',
      runId: params.runId,
      taskId: params.taskId,
      projectId: params.projectId,
      model: params.model,
      details: params.details,
      blocked: true,
      blockReason: params.reason,
    });
  },

  secretAccess(params: {
    runId?: string;
    projectId?: string;
    secretName: string;
    purpose: string;
  }) {
    return writeAudit({
      eventType: 'secret_access',
      actor: 'system',
      runId: params.runId,
      projectId: params.projectId,
      details: { secretName: params.secretName, purpose: params.purpose },
    });
  },

  escalation(params: {
    runId?: string;
    taskId?: string;
    projectId?: string;
    fromModel: string;
    toModel: string;
    reason: string;
  }) {
    return writeAudit({
      eventType: 'escalation',
      actor: 'system',
      runId: params.runId,
      taskId: params.taskId,
      projectId: params.projectId,
      model: params.toModel,
      details: {
        fromModel: params.fromModel,
        toModel: params.toModel,
        reason: params.reason,
      },
    });
  },

  humanApproval(params: {
    projectId?: string;
    backlogItemId?: string;
    what: 'spec' | 'plan' | 'merge' | 'kaizen';
    approvedBy: string;
  }) {
    return writeAudit({
      eventType: 'human_approval',
      actor: 'human',
      projectId: params.projectId,
      details: { what: params.what, approvedBy: params.approvedBy, backlogItemId: params.backlogItemId },
    });
  },
};

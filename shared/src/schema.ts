// Drizzle schema (SQLite) — single source of truth for factory DB shape.
// Consumed by: @mandalore/worker (migrations + queries), @mandalore/app (types + server-side queries).

import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// ─── helpers ────────────────────────────────────────────────────
const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
};

// ─── projects ───────────────────────────────────────────────────
export const projects = sqliteTable(
  'projects',
  {
    id: text('id').primaryKey(), // uuid
    slug: text('slug').notNull(), // e.g. "neoduck"
    name: text('name').notNull(),
    repoPath: text('repo_path').notNull(), // local path
    repoRemoteUrl: text('repo_remote_url'),
    defaultBranch: text('default_branch').notNull().default('main'),
    vercelProjectId: text('vercel_project_id'),
    githubRepo: text('github_repo'), // "owner/repo"
    detectedLanguages: text('detected_languages', { mode: 'json' }).$type<string[]>(),
    gateConfig: text('gate_config', { mode: 'json' }).$type<Record<string, unknown>>(),
    wikiScope: text('wiki_scope').notNull().default('dedicated'), // 'global' | 'dedicated'
    budgetTokensPerRun: integer('budget_tokens_per_run').notNull().default(2_000_000),
    budgetTokensPerBacklogItem: integer('budget_tokens_per_backlog_item')
      .notNull()
      .default(500_000),
    maxParallelWorkers: integer('max_parallel_workers').notNull().default(2),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    ...timestamps,
  },
  (t) => ({
    slugUx: uniqueIndex('projects_slug_ux').on(t.slug),
  }),
);

// ─── backlog_items ──────────────────────────────────────────────
export const backlogItems = sqliteTable(
  'backlog_items',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull(),
    status: text('status').notNull().default('inbox'),
    priority: text('priority').notNull().default('normal'),
    labels: text('labels', { mode: 'json' }).$type<string[]>().default(sql`'[]'`),
    estimatedTasks: integer('estimated_tasks'),
    approvedBy: text('approved_by'),
    approvedAt: integer('approved_at', { mode: 'timestamp_ms' }),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    assignedMode: text('assigned_mode'), // 'local_claude_hybrid' | 'routine' | 'local_only'
    ...timestamps,
  },
  (t) => ({
    byProject: index('backlog_by_project').on(t.projectId),
    byStatus: index('backlog_by_status').on(t.status),
    byPriority: index('backlog_by_priority').on(t.priority),
  }),
);

// ─── specs ──────────────────────────────────────────────────────
export const specs = sqliteTable(
  'specs',
  {
    id: text('id').primaryKey(),
    backlogItemId: text('backlog_item_id')
      .notNull()
      .references(() => backlogItems.id, { onDelete: 'cascade' }),
    version: integer('version').notNull().default(1),
    content: text('content').notNull(), // markdown
    createdByModel: text('created_by_model').notNull(),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    costUsd: real('cost_usd').notNull().default(0), // usually 0 on subscription
    wikiRefs: text('wiki_refs', { mode: 'json' }).$type<string[]>(), // which wiki pages cited
    approvedAt: integer('approved_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (t) => ({
    byBacklog: index('specs_by_backlog').on(t.backlogItemId),
  }),
);

// ─── plans ──────────────────────────────────────────────────────
export const plans = sqliteTable(
  'plans',
  {
    id: text('id').primaryKey(),
    backlogItemId: text('backlog_item_id')
      .notNull()
      .references(() => backlogItems.id, { onDelete: 'cascade' }),
    specId: text('spec_id')
      .notNull()
      .references(() => specs.id, { onDelete: 'cascade' }),
    version: integer('version').notNull().default(1),
    content: text('content').notNull(), // markdown
    taskCount: integer('task_count').notNull().default(0),
    createdByModel: text('created_by_model').notNull(),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    costUsd: real('cost_usd').notNull().default(0),
    approvedAt: integer('approved_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (t) => ({
    byBacklog: index('plans_by_backlog').on(t.backlogItemId),
  }),
);

// ─── tasks ──────────────────────────────────────────────────────
export const tasks = sqliteTable(
  'tasks',
  {
    id: text('id').primaryKey(),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id, { onDelete: 'cascade' }),
    backlogItemId: text('backlog_item_id') // denormalized for faster lookup
      .notNull()
      .references(() => backlogItems.id, { onDelete: 'cascade' }),
    orderIndex: integer('order_index').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(), // markdown, detailed task spec
    acceptanceCriteria: text('acceptance_criteria'), // explicit success criteria (Karpathy)
    dependencies: text('dependencies', { mode: 'json' })
      .$type<string[]>()
      .default(sql`'[]'`),
    status: text('status').notNull().default('pending'),
    assignedModel: text('assigned_model'),
    assignedProvider: text('assigned_provider'), // ModelProvider enum
    worktreePath: text('worktree_path'),
    branchName: text('branch_name'),
    prNumber: integer('pr_number'),
    prUrl: text('pr_url'),
    retryCount: integer('retry_count').notNull().default(0),
    escalationLevel: integer('escalation_level').notNull().default(0), // 0=initial,1=sonnet,2=opus
    lastError: text('last_error'),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (t) => ({
    byPlan: index('tasks_by_plan').on(t.planId),
    byBacklog: index('tasks_by_backlog').on(t.backlogItemId),
    byStatus: index('tasks_by_status').on(t.status),
  }),
);

// ─── runs (every execution attempt) ──────────────────────────────
export const runs = sqliteTable(
  'runs',
  {
    id: text('id').primaryKey(),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    attempt: integer('attempt').notNull(),
    model: text('model').notNull(),
    provider: text('provider').notNull(), // ModelProvider enum
    transportMode: text('transport_mode').notNull(), // TransportMode enum
    startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
    endedAt: integer('ended_at', { mode: 'timestamp_ms' }),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    costUsd: real('cost_usd').notNull().default(0),
    exitCode: integer('exit_code'),
    status: text('status').notNull().default('running'), // 'running' | 'success' | 'gate_failed' | 'error' | 'killed'
    logFilePath: text('log_file_path'),
    diffFilePath: text('diff_file_path'),
    toolCallCount: integer('tool_call_count').notNull().default(0),
    bashCallCount: integer('bash_call_count').notNull().default(0),
    fileWriteCount: integer('file_write_count').notNull().default(0),
    linesChanged: integer('lines_changed'),
    ...timestamps,
  },
  (t) => ({
    byTask: index('runs_by_task').on(t.taskId),
    byStatus: index('runs_by_status').on(t.status),
  }),
);

// ─── gate_results (quality gates per run) ────────────────────────
export const gateResults = sqliteTable(
  'gate_results',
  {
    id: text('id').primaryKey(),
    runId: text('run_id')
      .notNull()
      .references(() => runs.id, { onDelete: 'cascade' }),
    gateName: text('gate_name').notNull(),
    status: text('status').notNull(),
    durationMs: integer('duration_ms').notNull().default(0),
    stdout: text('stdout'),
    stderr: text('stderr'),
    exitCode: integer('exit_code'),
    ...timestamps,
  },
  (t) => ({
    byRun: index('gates_by_run').on(t.runId),
  }),
);

// ─── artifacts ──────────────────────────────────────────────────
export const artifacts = sqliteTable(
  'artifacts',
  {
    id: text('id').primaryKey(),
    runId: text('run_id')
      .notNull()
      .references(() => runs.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(), // 'diff' | 'log' | 'screenshot' | 'report' | 'gate_output'
    path: text('path').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    mimeType: text('mime_type'),
    ...timestamps,
  },
  (t) => ({
    byRun: index('artifacts_by_run').on(t.runId),
  }),
);

// ─── cost_events (detailed per-call) ─────────────────────────────
export const costEvents = sqliteTable(
  'cost_events',
  {
    id: text('id').primaryKey(),
    runId: text('run_id').references(() => runs.id, { onDelete: 'set null' }),
    backlogItemId: text('backlog_item_id').references(() => backlogItems.id, {
      onDelete: 'set null',
    }),
    projectId: text('project_id').references(() => projects.id, {
      onDelete: 'set null',
    }),
    model: text('model').notNull(),
    provider: text('provider').notNull(),
    transportMode: text('transport_mode').notNull(),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    costUsd: real('cost_usd').notNull().default(0),
    timestamp: integer('timestamp', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    byProject: index('costs_by_project').on(t.projectId),
    byRun: index('costs_by_run').on(t.runId),
    byTimestamp: index('costs_by_timestamp').on(t.timestamp),
  }),
);

// ─── audit_log (security-critical) ───────────────────────────────
export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    eventType: text('event_type').notNull(), // AuditEventType enum
    runId: text('run_id').references(() => runs.id, { onDelete: 'set null' }),
    taskId: text('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    projectId: text('project_id').references(() => projects.id, {
      onDelete: 'set null',
    }),
    actor: text('actor').notNull(), // 'agent' | 'human' | 'system'
    model: text('model'),
    details: text('details', { mode: 'json' }).$type<Record<string, unknown>>(),
    blocked: integer('blocked', { mode: 'boolean' }).notNull().default(false),
    blockReason: text('block_reason'),
    timestamp: integer('timestamp', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    byEventType: index('audit_by_event_type').on(t.eventType),
    byRun: index('audit_by_run').on(t.runId),
    byProject: index('audit_by_project').on(t.projectId),
    byTimestamp: index('audit_by_timestamp').on(t.timestamp),
    byBlocked: index('audit_by_blocked').on(t.blocked),
  }),
);

// ─── wiki_pages (index of markdown files on disk) ────────────────
export const wikiPages = sqliteTable(
  'wiki_pages',
  {
    id: text('id').primaryKey(),
    scope: text('scope').notNull(), // 'global' | '<project-slug>' | 'raw'
    slug: text('slug').notNull(), // file slug, no extension
    filePath: text('file_path').notNull(), // relative to wiki/
    title: text('title').notNull(),
    type: text('type').notNull(), // WikiPageType enum
    tags: text('tags', { mode: 'json' }).$type<string[]>().default(sql`'[]'`),
    relatedPages: text('related_pages', { mode: 'json' })
      .$type<string[]>()
      .default(sql`'[]'`),
    sourcePaths: text('source_paths', { mode: 'json' })
      .$type<string[]>()
      .default(sql`'[]'`),
    version: integer('version').notNull().default(1),
    contentHash: text('content_hash').notNull(), // sha256 of body
    wordCount: integer('word_count').notNull().default(0),
    lastEditedBy: text('last_edited_by'), // 'agent' | 'human' | 'lint'
    lastLintAt: integer('last_lint_at', { mode: 'timestamp_ms' }),
    stale: integer('stale', { mode: 'boolean' }).notNull().default(false),
    orphan: integer('orphan', { mode: 'boolean' }).notNull().default(false),
    ...timestamps,
  },
  (t) => ({
    scopeSlugUx: uniqueIndex('wiki_scope_slug_ux').on(t.scope, t.slug),
    byType: index('wiki_by_type').on(t.type),
    byScope: index('wiki_by_scope').on(t.scope),
    byStale: index('wiki_by_stale').on(t.stale),
  }),
);

// ─── wiki_log (operations on the wiki) ───────────────────────────
export const wikiLog = sqliteTable(
  'wiki_log',
  {
    id: text('id').primaryKey(),
    operation: text('operation').notNull(), // 'ingest' | 'query' | 'lint' | 'update' | 'delete' | 'merge_update'
    scope: text('scope').notNull(),
    pageSlug: text('page_slug'),
    summary: text('summary').notNull(),
    model: text('model'),
    relatedRunId: text('related_run_id'),
    timestamp: integer('timestamp', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => ({
    byTimestamp: index('wiki_log_by_timestamp').on(t.timestamp),
    byOperation: index('wiki_log_by_operation').on(t.operation),
  }),
);

// ─── secret_refs (references only, no actual secrets) ────────────
// Actual secret values live in OS keychain or encrypted vault.
// This table maps human-friendly names to keychain refs.
export const secretRefs = sqliteTable(
  'secret_refs',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').references(() => projects.id, {
      onDelete: 'cascade',
    }), // null = global
    name: text('name').notNull(), // e.g. 'GITHUB_TOKEN'
    keychainKey: text('keychain_key').notNull(), // reference into OS keychain
    description: text('description'),
    lastAccessedAt: integer('last_accessed_at', { mode: 'timestamp_ms' }),
    lastRotatedAt: integer('last_rotated_at', { mode: 'timestamp_ms' }),
    rotationPeriodDays: integer('rotation_period_days').default(90),
    ...timestamps,
  },
  (t) => ({
    projectNameUx: uniqueIndex('secret_project_name_ux').on(t.projectId, t.name),
  }),
);

// ─── model_quotas (track Max sub usage) ──────────────────────────
export const modelQuotas = sqliteTable(
  'model_quotas',
  {
    id: text('id').primaryKey(),
    provider: text('provider').notNull(), // 'claude_code_cli' | 'ollama' | etc
    model: text('model').notNull(),
    windowStart: integer('window_start', { mode: 'timestamp_ms' }).notNull(),
    windowEnd: integer('window_end', { mode: 'timestamp_ms' }).notNull(),
    tokensUsed: integer('tokens_used').notNull().default(0),
    messagesUsed: integer('messages_used').notNull().default(0),
    quotaLimit: integer('quota_limit'),
    alertThresholdPct: integer('alert_threshold_pct').notNull().default(80),
    pausedAt: integer('paused_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (t) => ({
    byProvider: index('quotas_by_provider').on(t.provider),
    byWindow: index('quotas_by_window').on(t.windowStart, t.windowEnd),
  }),
);

// ─── skill_installations ─────────────────────────────────────────
export const skillInstallations = sqliteTable(
  'skill_installations',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').references(() => projects.id, {
      onDelete: 'cascade',
    }), // null = factory-global
    skillName: text('skill_name').notNull(),
    source: text('source').notNull(), // url or 'factory-builtin'
    version: text('version'),
    installedAt: integer('installed_at', { mode: 'timestamp_ms' }).notNull(),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    ...timestamps,
  },
  (t) => ({
    projectSkillUx: uniqueIndex('skill_project_name_ux').on(t.projectId, t.skillName),
  }),
);

// ─── routines (Claude Routines for long-horizon tasks) ───────────
export const routines = sqliteTable(
  'routines',
  {
    id: text('id').primaryKey(),
    backlogItemId: text('backlog_item_id')
      .notNull()
      .references(() => backlogItems.id, { onDelete: 'cascade' }),
    externalRoutineId: text('external_routine_id'), // Claude-side routine id
    status: text('status').notNull().default('pending'), // 'pending' | 'running' | 'completed' | 'failed'
    prompt: text('prompt').notNull(),
    webhookSecret: text('webhook_secret').notNull(),
    submittedAt: integer('submitted_at', { mode: 'timestamp_ms' }),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    resultPrUrl: text('result_pr_url'),
    ...timestamps,
  },
  (t) => ({
    byBacklog: index('routines_by_backlog').on(t.backlogItemId),
    byStatus: index('routines_by_status').on(t.status),
  }),
);

// ─── Type exports ────────────────────────────────────────────────
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

export type BacklogItem = typeof backlogItems.$inferSelect;
export type NewBacklogItem = typeof backlogItems.$inferInsert;

export type Spec = typeof specs.$inferSelect;
export type NewSpec = typeof specs.$inferInsert;

export type Plan = typeof plans.$inferSelect;
export type NewPlan = typeof plans.$inferInsert;

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;

export type Run = typeof runs.$inferSelect;
export type NewRun = typeof runs.$inferInsert;

export type GateResult = typeof gateResults.$inferSelect;
export type NewGateResult = typeof gateResults.$inferInsert;

export type Artifact = typeof artifacts.$inferSelect;
export type NewArtifact = typeof artifacts.$inferInsert;

export type CostEvent = typeof costEvents.$inferSelect;
export type NewCostEvent = typeof costEvents.$inferInsert;

export type AuditLog = typeof auditLog.$inferSelect;
export type NewAuditLog = typeof auditLog.$inferInsert;

export type WikiPage = typeof wikiPages.$inferSelect;
export type NewWikiPage = typeof wikiPages.$inferInsert;

export type WikiLog = typeof wikiLog.$inferSelect;
export type NewWikiLog = typeof wikiLog.$inferInsert;

export type SecretRef = typeof secretRefs.$inferSelect;
export type NewSecretRef = typeof secretRefs.$inferInsert;

export type ModelQuota = typeof modelQuotas.$inferSelect;
export type NewModelQuota = typeof modelQuotas.$inferInsert;

export type SkillInstallation = typeof skillInstallations.$inferSelect;
export type NewSkillInstallation = typeof skillInstallations.$inferInsert;

export type Routine = typeof routines.$inferSelect;
export type NewRoutine = typeof routines.$inferInsert;

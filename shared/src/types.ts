// Shared runtime types not represented in the DB schema.

import { z } from 'zod';

// ─── Gate config ────────────────────────────────────────────────
export const GateDefinitionSchema = z.object({
  cmd: z.string(),
  timeout: z.number().int().positive().default(300),
  strict: z.boolean().default(true),
  optional: z.boolean().default(false),
  cwd: z.string().optional(),
  env: z.record(z.string()).optional(),
});

export const GateConfigSchema = z.object({
  version: z.literal(1),
  gates: z.record(GateDefinitionSchema),
  vercel: z
    .object({
      project_id: z.string().optional(),
      smoke_test: z.string().optional(),
    })
    .optional(),
  budget: z
    .object({
      per_backlog_tokens: z.number().int().positive().optional(),
      per_run_tokens: z.number().int().positive().optional(),
    })
    .optional(),
});

export type GateDefinition = z.infer<typeof GateDefinitionSchema>;
export type GateConfig = z.infer<typeof GateConfigSchema>;

// ─── Router decision ────────────────────────────────────────────
export interface RouterDecision {
  model: string;
  provider: string; // ModelProvider
  transportMode: string; // TransportMode
  reason: string;
  escalationLevel: number;
}

// ─── Task routing context ───────────────────────────────────────
export interface TaskContext {
  taskId: string;
  title: string;
  description: string;
  acceptanceCriteria: string | null;
  estimatedLocRange: [number, number] | null;
  affectedFileCount: number | null;
  complexity: 'simple' | 'moderate' | 'complex' | 'unknown';
  dependencies: string[];
  wikiRefs: string[];
  retryCount: number;
  escalationLevel: number;
}

// ─── Spec content (markdown document front matter) ──────────────
export const SpecFrontMatterSchema = z.object({
  backlog_item_id: z.string(),
  version: z.number().int().positive(),
  title: z.string(),
  user_story: z.string().optional(),
  goals: z.array(z.string()),
  non_goals: z.array(z.string()),
  acceptance_criteria: z.array(z.string()),
  open_questions: z.array(z.string()).default([]),
  wiki_refs: z.array(z.string()).default([]),
});

export type SpecFrontMatter = z.infer<typeof SpecFrontMatterSchema>;

// ─── Plan content (markdown document front matter) ──────────────
export const PlanTaskSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  acceptance_criteria: z.array(z.string()),
  dependencies: z.array(z.string()).default([]),
  est_loc: z.number().int().nonnegative().optional(),
  touches_files: z.array(z.string()).default([]),
  complexity_hint: z.enum(['simple', 'moderate', 'complex']).default('moderate'),
});

export const PlanFrontMatterSchema = z.object({
  backlog_item_id: z.string(),
  spec_id: z.string(),
  version: z.number().int().positive(),
  tasks: z.array(PlanTaskSchema),
  execution_strategy: z.enum(['sequential', 'parallel_dag', 'routine']).default('parallel_dag'),
});

export type PlanTask = z.infer<typeof PlanTaskSchema>;
export type PlanFrontMatter = z.infer<typeof PlanFrontMatterSchema>;

// ─── Audit event payloads ───────────────────────────────────────
export const AuditDetailsSchemas = {
  agent_tool_call: z.object({
    tool: z.string(),
    args_summary: z.string(),
    result_size: z.number().optional(),
  }),
  agent_bash_command: z.object({
    command: z.string(),
    cwd: z.string().optional(),
    allowed: z.boolean(),
  }),
  agent_file_write: z.object({
    path: z.string(),
    bytes: z.number(),
    lines_added: z.number().optional(),
    lines_removed: z.number().optional(),
  }),
  agent_blocked: z.object({
    reason: z.string(),
    attempted: z.string(),
  }),
  secret_access: z.object({
    secret_name: z.string(),
    scope: z.string(),
  }),
} as const;

// ─── Wiki front matter ──────────────────────────────────────────
export const WikiFrontMatterSchema = z.object({
  title: z.string(),
  type: z.string(),
  tags: z.array(z.string()).default([]),
  created: z.string(),
  updated: z.string(),
  sources: z.array(z.string()).default([]),
  related: z.array(z.string()).default([]),
  version: z.number().int().positive().default(1),
  status: z.enum(['draft', 'accepted', 'superseded', 'deprecated']).optional(),
});

export type WikiFrontMatter = z.infer<typeof WikiFrontMatterSchema>;

// ─── Project config file (.factory/project.yaml) ────────────────
export const ProjectConfigSchema = z.object({
  version: z.literal(1),
  name: z.string(),
  slug: z.string(),
  default_branch: z.string().default('main'),
  vercel: z
    .object({
      project_id: z.string().optional(),
      team_id: z.string().optional(),
    })
    .optional(),
  wiki: z.object({
    scope: z.enum(['global', 'dedicated']).default('dedicated'),
  }),
  budget: z.object({
    per_run_tokens: z.number().int().positive().default(2_000_000),
    per_backlog_tokens: z.number().int().positive().default(500_000),
  }),
  parallelism: z.object({
    max_workers: z.number().int().min(1).max(5).default(2),
  }),
  skills: z.array(z.string()).default([
    'karpathy-guidelines',
    'spec-writer',
    'plan-writer',
    'security-review',
    'wiki-maintainer',
  ]),
  routing: z
    .object({
      default_local_model: z.string().default('qwen3-coder-next'),
      escalation_chain: z.array(z.string()).default(['claude-sonnet-4-6', 'claude-opus-4-6']),
    })
    .default({}),
});

export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;

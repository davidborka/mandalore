// Centralized enums used across factory packages.

export const BacklogStatus = {
  inbox: 'inbox',
  specifying: 'specifying',
  spec_review: 'spec_review',
  planning: 'planning',
  plan_review: 'plan_review',
  queued: 'queued',
  running: 'running',
  review: 'review',
  done: 'done',
  failed: 'failed',
  cancelled: 'cancelled',
} as const;
export type BacklogStatus = (typeof BacklogStatus)[keyof typeof BacklogStatus];

export const TaskStatus = {
  pending: 'pending',
  in_progress: 'in_progress',
  gate_failed: 'gate_failed',
  escalated: 'escalated',
  awaiting_review: 'awaiting_review',
  done: 'done',
  abandoned: 'abandoned',
} as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

export const GateName = {
  build: 'build',
  lint: 'lint',
  typecheck: 'typecheck',
  test: 'test',
  e2e: 'e2e',
  security_audit: 'security_audit',
  simplicity_check: 'simplicity_check',
} as const;
export type GateName = (typeof GateName)[keyof typeof GateName];

export const GateStatus = {
  pass: 'pass',
  fail: 'fail',
  skip: 'skip',
  timeout: 'timeout',
} as const;
export type GateStatus = (typeof GateStatus)[keyof typeof GateStatus];

export const ModelProvider = {
  ollama: 'ollama',
  claude_code_cli: 'claude_code_cli', // Max subscription transport
  claude_routine: 'claude_routine', // cloud-async, Max subscription
  openai_codex: 'openai_codex', // optional
  litellm_proxy: 'litellm_proxy',
} as const;
export type ModelProvider = (typeof ModelProvider)[keyof typeof ModelProvider];

export const TransportMode = {
  subscription: 'subscription', // Claude Max plan, flat rate
  local: 'local', // Ollama
  api_key: 'api_key', // pay-per-token, escape hatch
} as const;
export type TransportMode = (typeof TransportMode)[keyof typeof TransportMode];

export const Language = {
  typescript: 'typescript',
  javascript: 'javascript',
  python: 'python',
  go: 'go',
  rust: 'rust',
  ruby: 'ruby',
  php: 'php',
  java: 'java',
  kotlin: 'kotlin',
  swift: 'swift',
  other: 'other',
} as const;
export type Language = (typeof Language)[keyof typeof Language];

export const WikiPageType = {
  concept: 'concept',
  tool: 'tool',
  decision: 'decision',
  entity: 'entity',
  research: 'research',
  incident: 'incident',
  pattern: 'pattern',
  feature: 'feature',
  runbook: 'runbook',
  skill: 'skill',
  index: 'index',
  log: 'log',
} as const;
export type WikiPageType = (typeof WikiPageType)[keyof typeof WikiPageType];

export const AuditEventType = {
  agent_tool_call: 'agent_tool_call',
  agent_bash_command: 'agent_bash_command',
  agent_file_write: 'agent_file_write',
  agent_blocked: 'agent_blocked',
  secret_access: 'secret_access',
  git_operation: 'git_operation',
  pr_created: 'pr_created',
  merge_approved: 'merge_approved',
  budget_exceeded: 'budget_exceeded',
  escalation: 'escalation',
  human_approval: 'human_approval',
} as const;
export type AuditEventType = (typeof AuditEventType)[keyof typeof AuditEventType];

export const Priority = {
  low: 'low',
  normal: 'normal',
  high: 'high',
  urgent: 'urgent',
} as const;
export type Priority = (typeof Priority)[keyof typeof Priority];

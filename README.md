# Mandalore

> **M**ulti-project **A**utonomous **N**ative **D**eveloper with **A**daptive **L**LM **O**rchestration, **R**eview & **E**valuation

**Local-first, web-UI-driven autonomous coding factory.** Built for a single operator on modern consumer hardware (primary target: Windows 11 + RTX 5080 + 64 GB RAM), but runs anywhere Node + Docker + Ollama run.

Mandalore orchestrates multiple git repositories in parallel, drives them through strict quality gates, and supports 6+ hour autonomous runs — without ever trading quality for cost. Every Claude call flows through a **Claude Max subscription** (not pay-per-token APIs); local coding work is done by Ollama models (default: `qwen3-coder-next`) and escalates to Sonnet → Opus → Claude Routines only when gates demand it.

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the full system design and [`wiki/global/concepts/ai-scrum-vision.md`](./wiki/global/concepts/ai-scrum-vision.md) for the long-term direction (AI Scrum).

> 🚧 **Status — `v0.1.0-alpha` (work-in-progress).** The docs, ADRs, architecture, database schema, foundational worker layer (audit log, LLM router, secret vault, git worktrees), and UI shell are in place. The agent runtime, quality gates, Ralph-loop executor, Kaizen scheduler, and most UI pages are still being built. Nothing runs end-to-end yet. Stars and issues welcome; PRs will open once Slice 2 lands.

> ⚠️ **Not affiliated with Disney / Lucasfilm.** "Mandalore" here is a backronym (see above) chosen for its connotation of discipline and craftsmanship in code. This project contains no Star Wars content, imagery, or references. See `NOTICE`.

## Core principles

1. **Quality is never traded for cost.** See [ADR-004](./wiki/global/decisions/004-quality-never-traded-for-cost.md). The Max subscription + local-first routing already bound cost; inside that envelope, gates stay strict.
2. **Claude Max subscription only.** See [ADR-001](./wiki/global/decisions/001-use-claude-max-subscription.md). No pay-per-token API keys. Ever.
3. **Human approval at three points: spec, plan, merge.** Plus a fourth for Kaizen — see [ADR-003](./wiki/global/decisions/003-kaizen-requires-human-approval.md).
4. **Three composed loops.** Outer Spec-Driven, middle Ralph (bounded iteration), inner Karpathy self-check. See [`wiki/global/concepts/three-loops.md`](./wiki/global/concepts/three-loops.md).
5. **1% a day.** Daily [Kaizen pattern](./wiki/global/patterns/kaizen-daily.md) — one small, evidence-backed improvement to the factory itself per day. Compounding beats heroics.

## Quick start

### Prerequisites

- Windows 11 + WSL2 + Docker Desktop (macOS/Linux also work; scripts are pwsh-first)
- Node.js 20+ and pnpm 9+ (`winget install OpenJS.NodeJS.LTS`, `npm i -g pnpm`)
- Git + GitHub CLI (`gh auth login`)
- Claude Code CLI (`winget install Anthropic.ClaudeCode`) + `claude login` under your Max subscription
- Ollama (`winget install Ollama.Ollama`)
- Python 3.11+ (for Ollama helper scripts)

### Setup

```powershell
# 1. Clone Mandalore itself
cd C:\
git clone https://github.com/<you>/mandalore.git
cd mandalore

# 2. First-time setup (folders, config, .env.mandalore.example, pulls models metadata)
pwsh scripts/setup.ps1

# 3. Install dependencies
pnpm install

# 4. Docker Compose: LiteLLM + Redis
docker compose -f docker/docker-compose.yml up -d

# 5. Pull Ollama models (background, first run ~45 min)
pwsh scripts/pull-models.ps1

# 6. DB migrations
pnpm -F worker drizzle:push

# 7. Dev start
pnpm dev   # Next.js :3100, worker :3200
```

Open: <http://localhost:3100>

## Architecture summary

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the full design. The short version:

- **Web UI** — Next.js 16 + React 19 + Tailwind v4 + shadcn/ui. Kanban backlog, live run viewer, wiki browser, security dashboard.
- **Orchestrator** — Fastify 5 + Socket.IO + Inngest durable workflow on a single Node worker. Schedules tasks to parallel git worktrees, caps at ≤3 concurrent executors.
- **Executor** — runs the Ralph loop ([[patterns/ralph-loop]]) under Claude Code CLI headless mode.
- **Model Router** — LiteLLM proxy. Default local `qwen3-coder-next` (Ollama). Escalates to `claude-sonnet-4-6` → `claude-opus-4-6` → Claude Routines (all on the Max subscription).
- **Quality Gates** — strict by default: build, lint, typecheck, test, security_audit, simplicity_check. Making a gate non-strict requires a spec acceptance criterion.
- **Wiki** — LLM-maintained, Obsidian-compatible knowledge base on disk. Three-layer: `raw/` (immutable) + `{scope}/` (curated) + `schema.md` (meta).
- **Skills** — agent prompts under `.factory/skills/` — `spec-writer`, `plan-writer`, `ralph-loop`, `kaizen`, `security-review`, `wiki-maintainer`, `karpathy-guidelines`.
- **Security** — 6-layer defense (sandboxed worktrees, PreToolUse hooks, secret vault in OS keychain, network allowlist, audit log, human approval on merges). Lethal-trifecta threat model (Willison).

## Workspace layout

```
<repo-root>/
├── app/                # Next.js UI (:3100)
├── worker/             # Fastify orchestrator + executors (:3200)
├── shared/             # @mandalore/shared — Drizzle schema + Zod types + enums
├── wiki/               # LLM-maintained knowledge base (git repo)
│   ├── global/         # cross-project knowledge (concepts, patterns, decisions/ADRs, skills)
│   ├── raw/            # immutable research sources
│   └── {project}/      # per-project knowledge
├── projects/           # managed git repos (each with its own main/ + worktrees/)
├── storage/            # SQLite DB (mandalore.sqlite) + logs + artifacts
├── secrets/            # encrypted vault (OS keychain backed)
├── docker/             # docker-compose: LiteLLM + Redis
├── scripts/            # setup.ps1, pull-models.ps1, etc.
└── .factory/           # factory self-config + skills
```

## Basic flow

1. **Add a project** (UI → "Add Project") — GitHub repo URL or local path.
2. **Create a backlog item** (UI → "+ New") — natural-language intent.
3. **Spec** — [`spec-writer`](./factory/skills/spec-writer/SKILL.md) drafts spec.md (what + why, not how). **You approve.**
4. **Plan** — [`plan-writer`](./factory/skills/plan-writer/SKILL.md) produces a DAG of surgical tasks with `touches_files` + `complexity_hint`. **You approve.**
5. **Autonomous run** — up to 3 parallel executors running the [Ralph loop](./wiki/global/patterns/ralph-loop.md) on qwen3-coder-next, escalating to Sonnet/Opus/Routines on stuck gates.
6. **Quality gates** — language-aware, strict. Every AC maps to a passing gate or test.
7. **CI/CD** — PR auto-created, GitHub Actions mirrors the gates, Vercel preview, Playwright smoke.
8. **Review & merge** — reviewer agent digests the diff + gates. **You approve the merge.**
9. **Wiki update** — PostMerge agent distills lessons into the wiki.
10. **End-of-day Kaizen** — agent reads last 24h telemetry, proposes ONE small factory-self improvement. **You approve it the next morning.**

## Cost envelope (typical indie single-user)

| Item | Monthly |
|------|---------|
| Claude Max subscription | $100 |
| Vercel Pro (if used) | $20 |
| GitHub | free |
| Ollama + electricity | ~$5–10 |
| **Total** | **~$125–130/mo** |

**No pay-per-token API costs.** Every Claude request uses your Max quota. See [ADR-001](./wiki/global/decisions/001-use-claude-max-subscription.md).

## Safety & security

- Docker / git-worktree sandbox per executor, non-root, default-deny network.
- PreToolUse hooks: bash allowlist, path checks, secret denylist.
- Secret vault: values in OS keychain, references (never values) in DB.
- Dual CI/CD: local gates + GitHub Actions + Vercel preview + Playwright smoke.
- Audit log on every agent action (tool call, gate run, escalation).
- Human approval: spec, plan, merge, Kaizen.
- Production credentials never enter the agent context.
- Wiki = persistent cross-session memory, not the local chat context.

## Status

MVP, active development since 2026-04-17. Roadmap lives in [`ARCHITECTURE.md`](./ARCHITECTURE.md) §16.

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md). Security issues: see [`SECURITY.md`](./SECURITY.md).

## License

Apache 2.0 — see [`LICENSE`](./LICENSE) and [`NOTICE`](./NOTICE). Managed projects (repos that Mandalore orchestrates) retain their own licenses.

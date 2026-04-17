# Mandalore — Architecture

**Verzió:** 0.2 (2026-04-17)
**Cél:** Lokális, web-UI-val kezelhető autonóm coding factory, ami **több különálló git repóban** hostolt, Vercel-deployolt projekteken dolgozik bármilyen nyelven, 6+ órán át autonóm módon, **szigorú quality gate-ekkel, rendes CI/CD pipeline-nal, és security-first szemlélettel**, 70/30 local-cloud hybrid modell-routinggal.

**Gép:** Windows + RTX 5080 (32GB VRAM) + 64GB RAM.

**Alapelvek:**
- **Multi-project:** egy factory instance több git repót kezel párhuzamosan, projektenként külön config, külön secrets, külön budget, külön wiki.
- **CI/CD integrált:** minden task PR-ként megy GitHubra, a remote CI (GitHub Actions) szintén fut — a factory lokális gate és a remote CI kettős védelem.
- **Security-first:** least privilege, sandboxed execution, secret isolation, audit log, no production creds, human approval minden merge-nél.
- **LLM Wiki mint tudásközpont:** minden projekt dokumentációja, kutatás, döntési log, architektúra-doksi egy LLM-karbantartott, cross-referenced markdown wikibe megy. Az agentek minden spec/plan/execute lépés előtt lekérdezik a wikit, minden merge után pedig frissítik. Ez a "persistent, compounding artifact" a factory memóriája.

---

## 1. Mit csinál egy feladat életciklusa?

```
[User: "Add password reset with email verification"]
        │
        ▼
┌─────────────────────────┐
│ 1. INTAKE (Backlog UI)  │  kategorizál, priorizál, projekt hozzárendel
└──────────┬──────────────┘
           ▼
┌─────────────────────────┐
│ 2. SPEC (Opus 4.6)      │  spec.md: user stories, acceptance criteria, non-goals
└──────────┬──────────────┘
           ▼ [human approve]
┌─────────────────────────┐
│ 3. PLAN (Opus 4.6)      │  plan.md: 5–15 atomic task, ≤200 LOC/task, függőségek
└──────────┬──────────────┘
           ▼ [human approve]
┌─────────────────────────┐
│ 4. QUEUE                │  task queue, worktree allokáció
└──────────┬──────────────┘
           ▼ (parallel, max 3)
┌─────────────────────────┐
│ 5. EXECUTE              │  git worktree + Claude Agent SDK loop
│    (Qwen3-Coder-Next    │  eszközök: Read/Write/Edit/Bash/Grep
│     70% local;          │  retry 3x error context-szel → escalate
│     Sonnet 4.6 escalate │
│     Opus review)        │
└──────────┬──────────────┘
           ▼
┌─────────────────────────┐
│ 6. QUALITY GATES        │  detect language → build, lint, typecheck, test
│    (strict, minden      │  fail → retry / escalate / manual review
│     kötelező)           │
└──────────┬──────────────┘
           ▼ [optional: Opus code review]
┌─────────────────────────┐
│ 7. REVIEW (UI)          │  diff viewer, approve/reject, commit to branch
└──────────┬──────────────┘
           ▼ (ha minden task zöld)
┌─────────────────────────┐
│ 8. DEPLOY (Vercel)      │  preview deploy + Playwright smoke test
└──────────┬──────────────┘
           ▼
[DONE — backlog item closed]
```

---

## 1.5 Három loop + Kaizen overlay (a Mandalore "idegrendszere")

A fenti lifecycle egy lineáris pipeline. A rendszer **valós** dinamikája három, egymásba ágyazott loopból áll, mindegyik más időskálán. Ezt ha összekeverjük, drift és runaway cost lesz belőle — ezt külön szeparáljuk.

**Részletes leírás:** [`wiki/global/concepts/three-loops.md`](./wiki/global/concepts/three-loops.md).

| Loop | Skála | Mit csinál | Kilépés |
|---|---|---|---|
| **Outer — Spec-Driven** | per-backlog-item, emberi figyelem perce/órája | `inbox → specifying → spec_review → planning → plan_review → queued → running → review → done` | human approval minden átlépéskor |
| **Middle — Ralph loop** | per-task, tight iteráció | `read state → Karpathy-check → smallest diff → apply → run gates → decide` | minden strict gate zöld, vagy escalate |
| **Inner — Karpathy self-check** | per-iteration | Think / Simplify / Surgical / Goal-driven négy kérdés | "igen" mind a négyre — különben pause |

```
┌─ Outer: Spec-Driven (human-in-the-loop) ────────────────────┐
│                                                               │
│  backlog → spec (approved) → plan (approved)                 │
│                                                               │
│  ┌─ Middle: Ralph loop (bounded auto-iteration) ────────┐   │
│  │                                                        │   │
│  │  ┌─ Inner: Karpathy self-check (per-iteration) ──┐   │   │
│  │  │  think → simplify → surgical → goal-driven    │   │   │
│  │  └────────────────────────────────────────────────┘   │   │
│  │                                                        │   │
│  │  gate run → decide → next iter / done / ESCALATE       │   │
│  │  MAX_ITERATIONS=6, budget-bound, stuck-detect=3        │   │
│  │  escalation: qwen3 → sonnet → opus → Routine           │   │
│  │                                                        │   │
│  └────────────────────────────────────────────────────────┘   │
│                                                               │
│  review → merge → PostMerge Wiki Writer → done               │
│                                                               │
└───────────────────────────────────────────────────────────────┘

   ┌─ Daily overlay: Kaizen (1% / nap) ──────────────────────┐
   │  End-of-day agent reads last 24h of telemetry           │
   │  from outer+middle+inner loops, writes ONE Kaizen card  │
   │  to wiki/global/kaizen/{date}.md + files a backlog item │
   │  in factory-self project. HUMAN APPROVES — never auto.  │
   │  See: wiki/global/patterns/kaizen-daily.md              │
   │  and  wiki/global/decisions/003-kaizen-requires-…md     │
   └──────────────────────────────────────────────────────────┘
```

### Miért így

1. **Minden loop külön exit feltétellel.** Outer human-on-approval, middle gate-green, inner smallest-change. Ha ezeket összekeverjük, a klasszikus "AI sose tudja mikor álljon meg" hiba jön.
2. **Minden loop saját órát használ.** Outer: percek. Middle: másodperc/iteráció. Inner: néhány token. A loop-határokat figyelve tudjuk szétbontani a latency-t: ha egy run lassú, konkrétan meg tudjuk mondani MELYIK loopban lassú.
3. **Escalation csak a middle-boundary-n történik.** Local model → Sonnet → Opus → Claude Routine. Az outer loop **nem escalatel** — egy rossz spec egy spec-probléma, nem modell-probléma.
4. **Kaizen mindhárom loopot figyeli** a *telemetry-n* keresztül (auditLog, gateResults, runs), NEM a kódot olvasva. Ez teszi a factory-t önmagára nézve observable-lé.

### Nem-negociálható invariánsok

Ezeket külön ADR-ek rögzítik (`wiki/global/decisions/`):

- **[ADR-001](./wiki/global/decisions/001-use-claude-max-subscription.md)** — Claude integration is subscription-only, no API keys.
- **[ADR-003](./wiki/global/decisions/003-kaizen-requires-human-approval.md)** — Kaizen-proposed factory changes NEVER auto-merge.
- **[ADR-004](./wiki/global/decisions/004-quality-never-traded-for-cost.md)** — Quality is never the variable that moves for cost savings.

Hosszútávú irány (vision, nem committed feature): **AI Scrum** — lásd [`wiki/global/concepts/ai-scrum-vision.md`](./wiki/global/concepts/ai-scrum-vision.md).

---

## 2. Komponens architektúra

```
┌─────────────────────────────────────────────────────────────┐
│                   Web UI (Next.js 16 App Router)            │
│   localhost:3000 — Tailscale-en távolról is elérhető        │
│   • Kanban backlog  • Run viewer  • Diff viewer             │
│   • Cost dashboard  • Model router config                   │
└──────────────────────┬──────────────────────────────────────┘
                       │ Server Actions / tRPC / REST
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                   Orchestrator (Node worker)                │
│   • Inngest dev server (durable workflow, 6h+ runs)         │
│   • BullMQ + Redis (alt.) — task queue + priorities         │
│   • State machine per backlog item                          │
│   • Cost budget enforcement                                 │
└─┬─────────┬──────────────────────┬──────────────────────────┘
  │         │                      │
  │         │                      ▼
  │         │          ┌─────────────────────────┐
  │         │          │  LiteLLM Proxy (Docker) │
  │         │          │  localhost:4000         │
  │         │          │  • Routes modell → cost │
  │         │          │  • Logs + cache         │
  │         │          │  • Fallback chain       │
  │         │          └──┬─────────┬────────────┘
  │         │             │         │
  │         │      ┌──────▼──┐  ┌──▼─────────────────┐
  │         │      │ Ollama  │  │ Claude/OpenAI APIs │
  │         │      │ :11434  │  │ api.anthropic.com  │
  │         │      │ Qwen3-  │  │ Opus 4.6, Sonnet   │
  │         │      │ Coder-  │  │ 4.6, GPT-5.3 Codex │
  │         │      │ Next    │  │                    │
  │         │      │ Codestr.│  └────────────────────┘
  │         │      └─────────┘
  │         ▼
  │   ┌─────────────────────────────────────┐
  │   │  Executor (per task, parallel ≤3)   │
  │   │  • Claude Agent SDK (headless loop) │
  │   │  • git worktree per task            │
  │   │  • MCP tools: fs, git, bash,        │
  │   │    playwright, context7             │
  │   │  • WebSocket log stream → UI        │
  │   └──────┬──────────────────────────────┘
  │          ▼
  │   ┌─────────────────────────────────────┐
  │   │  Quality Gate Runner                │
  │   │  • Language detect (package.json,   │
  │   │    go.mod, Cargo.toml, pyproject,   │
  │   │    requirements.txt, Gemfile)       │
  │   │  • Parallel gate exec               │
  │   │  • Retry w/ error context (3x)      │
  │   │  • Escalation ladder                │
  │   └─────────────────────────────────────┘
  ▼
┌─────────────────────────────────────────┐
│         Storage (SQLite + Drizzle)      │
│  • projects, backlog_items, specs,      │
│    plans, tasks, runs, artifacts,       │
│    cost_events, model_configs           │
│  (MVP: SQLite; later: Postgres)         │
└─────────────────────────────────────────┘
```

---

## 3. Stack

### Frontend (Web UI)
- Next.js 16 App Router + React 19
- Tailwind v4.2 (CSS-first config, `@theme`)
- shadcn/ui (CLI v4, `components.json`)
- Tremor charts cost/activity dashboardhoz
- Monaco Editor diff viewerhez
- `socket.io-client` live log streamhez
- `dnd-kit` Kanban drag-and-drop

### Backend (egy monorepo, Next.js server actions + külön Node worker)
- TypeScript strict
- Drizzle ORM + `better-sqlite3` (fejlesztéshez és MVP-hez)
- Inngest (local dev server) durable workflowhoz, vagy BullMQ+Redis alt.
- `socket.io` server live stream
- `simple-git` + native git CLI worktree managementhez
- Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`)
- `execa` process spawnoláshoz (quality gate runnerek)

### AI Layer
- **LiteLLM** Docker Desktop-on, config YAML routing táblával
- **Ollama** (Windows native binary) lokális modellekhez
- Modellek:
  - `qwen3-coder-next` (default local, agentic coding)
  - `qwen2.5-coder:32b` (frontend-heavy taskokra)
  - `codestral:25.12` (autocomplete/FIM, később)
  - `claude-opus-4-6` (spec, plan, review, escalation)
  - `claude-sonnet-4-6` (default cloud, escalation 1. szint)
  - `gpt-5.3-codex` (algoritmikus escalation, optional)

### MCP Servers (stdio, lokális)
- Filesystem MCP
- Git MCP
- Postgres/SQLite MCP
- Playwright MCP (Vercel preview smoke)
- Context7 MCP (verzió-specifikus doksik)
- Custom "factory" MCP (backlog/task state olvasás az agentből)

### Infrastruktúra
- Windows: Ollama natív, LiteLLM Docker Desktop-ban, Redis Docker-ben (ha BullMQ)
- Workspace: `C:\factory\projects\<projectname>` — az agent ezeken a repókon dolgozik
- Git: per-task worktree `<repo>/.worktrees/task-<id>`
- Logs: `.factory/runs/<run-id>/` struktúra

---

## 4. Adatmodell (Drizzle schema, főbb táblák)

```ts
projects:
  id, name, repo_path, vercel_project_id, default_branch,
  detected_languages (json), gate_config (json), created_at

backlog_items:
  id, project_id, title, description, status (enum:
    inbox|specifying|spec_review|planning|plan_review|queued|
    running|review|done|failed|cancelled),
  priority, created_at, approved_by, estimated_tasks

specs:
  id, backlog_item_id, version, content (md), created_by_model,
  tokens_in, tokens_out, cost_usd, approved_at

plans:
  id, backlog_item_id, version, content (md), task_count,
  created_by_model, tokens_in, tokens_out, cost_usd, approved_at

tasks:
  id, plan_id, order_index, title, description (md),
  dependencies (json array of task_ids),
  status (enum: pending|in_progress|gate_failed|escalated|
    done|abandoned|awaiting_review),
  worktree_path, branch_name, assigned_model,
  retry_count, created_at, completed_at

runs:
  id, task_id, attempt, model, started_at, ended_at,
  tokens_in, tokens_out, cost_usd, exit_code,
  log_file_path, diff_file_path, gate_results (json)

artifacts:
  id, run_id, kind (diff|log|screenshot|report), path, size_bytes

cost_events:
  id, run_id, model, tokens_in, tokens_out, cost_usd, timestamp

gate_results:
  id, run_id, gate_name (build|lint|typecheck|test|e2e),
  status (pass|fail|skip), duration_ms, stdout, stderr, exit_code
```

---

## 5. Model Router logika (70/30 hybrid, Max subscription flat-rate)

### 5.0 Transport elvek — Claude = subscription, nem API
**Kritikus döntés:** a factory NEM használ Anthropic Messages API-t pay-per-token módon. Minden Claude-hívás a user **Claude Pro Max előfizetésén** megy keresztül, Claude Code CLI-n át (headless mode). Ez fix $100/hó, nem változó cost, nagyságrendekkel olcsóbb autonóm 6h+ runoknál.

**Következmények:**
- Nincs `ANTHROPIC_API_KEY` env var az agent contextben
- OAuth login: user `claude login` egyszer, a token OS keychain-ben
- Minden spec/plan/review/execute agent spawn: `claude -p "<prompt>" --model <sonnet|opus> --output-format json` (subprocess)
- **Claude Agent SDK** (Node `@anthropic-ai/claude-agent-sdk`) programmatic módon ugyanezt teszi — headless loop, subscription auth
- Rate limit: Max plan nagylelkű, de nem végtelen — watchdog monitorozza, ha közelítünk a limithez, auto-pause + wait
- Lokális modellek (Qwen3-Coder-Next, stb.) az OpenAI-kompatibilis Ollama endpointon, LiteLLM proxyn át → **ezek is zero marginal cost**, csak elektromos áram

### 5.1 Claude Routines integráció
**Claude Code Routines** (2025. Q4 feature): scheduled/triggered autonóm feladatok, amelyeket Claude Code webes/CLI interfészen át indíthatsz, és órákig futnak subscription alatt.

**Factory ↔ Routines integráció**:
- A factory UI-n van egy **"Send to Claude Routine"** gomb egy backlog item-en (nagy, komplex feature-ökhöz)
- Ez létrehoz egy Routine-t a Claude oldalán: konfigurált prompt + a projekt repo URL + lock-olt config
- A Routine a cloud oldalon fut — nem fogyasztja a lokális gép erőforrásait
- Callback: Routine befejezésekor webhook a factory-ba → PR nyílik → lokális CI fut → review flow
- **Use-case split**:
  - **Lokális Claude Code** (spawn a factory-ból): napi feladatok, azonnal kell output, 5-60 perces taskok
  - **Claude Routine** (cloud): 1-6 órás komplex feature-ök, nagy repo-scan, nem kell real-time log
  - **Lokális Ollama** (Qwen): privát/repetitív/boilerplate, zero cost

### 5.2 Fázis → default transport
| Fázis | Default | Escalate 1 | Escalate 2 | Transport |
|-------|---------|------------|------------|-----------|
| Spec | Claude Opus 4.6 | — | — | Claude Code CLI (Max sub) |
| Plan | Claude Opus 4.6 | — | — | Claude Code CLI (Max sub) |
| Execute (code, simple) | Qwen3-Coder-Next | Claude Sonnet 4.6 | Claude Opus 4.6 | Ollama / Claude Code CLI |
| Execute (frontend-heavy) | Qwen 2.5 Coder 32B | Claude Sonnet 4.6 | — | Ollama / Claude Code CLI |
| Execute (algo/math) | Qwen3-Coder-Next | Claude Sonnet 4.6 | Claude Opus 4.6 | Ollama / Claude Code CLI |
| Execute (long-horizon, >1h) | Claude Routine | Claude Code CLI (local) | — | Claude.ai Routines (cloud, Max sub) |
| Review (code) | Claude Opus 4.6 | — | — | Claude Code CLI (Max sub) |
| Wiki writer | Claude Opus 4.6 | — | — | Claude Code CLI (Max sub) |
| Wiki lint (heti) | Claude Opus 4.6 | — | — | Claude Routine (overnight, heti) |

### 5.3 Routing heuristics (task-szinten)
1. Task < 1500 token, ≤3 fájl, minta-alapú → **Qwen3-Coder-Next (Ollama local)**
2. Task komplex refactor >5 fájl VAGY domain logic → **Claude Sonnet 4.6 via Claude Code CLI (Max sub)**
3. Task architektúrálisan nehéz, planning-intenzív → **Claude Opus 4.6 via Claude Code CLI (Max sub)**
4. Task várható wall-time >1 óra (megoldás-tér tág) → **Claude Routine (cloud)** — delegálás, nem blokkolja a helyi workert
5. Quality gate 2x elbukik lokálisan → **escalate Sonnet (Max sub)**
6. Quality gate 2x Sonnet-tel is → **escalate Opus (Max sub)**
7. Opus is elbukik → `awaiting_review`

### 5.4 Cost modell (subscription-first)
**Fix költségek (havi):**
- Claude Pro Max: $100/hó (primary, minden Claude usage ezen)
- Opcionális: OpenAI Codex Pro $20/hó (csak ha GPT-5.3 Codex kell algoritmikusra — MVP-ben kihagyható)
- Vercel Pro: $20/hó (Vercel deploy + preview)
- GitHub Copilot Business: opcionális, $19/user (IDE autocomplete-re, de Continue.dev + Codestral ingyen)

**Változó költségek (usage-based):**
- Ollama: csak elektromos áram (~20-60W inferencia)
- Vercel preview deploy: Max plan-ben bőven belefér
- Egyéb: semmi

**Budget a factory UI-ban:**
- Az ANTHROPIC API-kulcs mint default el van rejtve
- A "budget" mezők **tokent** mérnek (quota-tracking), nem USD-t
  - Per-backlog: default 500k Claude token (Max plan usage-ből)
  - Per-autonóm-run: default 2M Claude token
- Ha Max quota közelít → auto-pause + UI alert, lokális fallback ahol lehet
- USD tracking csak akkor, ha user manuálisan beenged API key-t (escape hatch)

### 5.5 Authentikáció és config
**Windows setup (egyszeri):**
```powershell
# 1. Claude Code telepítés
winget install Anthropic.ClaudeCode

# 2. OAuth login, Max subscription token OS keychain-be
claude login

# 3. Ellenőrzés
claude whoami   # "Authenticated as <email> (Max plan)"
```

**Factory oldal:**
- Nincs API kulcs a `.env`-ben
- Az orchestrator `spawn('claude', ['-p', prompt, ...])` hívásokat tesz
- A subprocess örökli a user OS keychainjéből az auth-ot (mint bármely más CLI)
- Claude Agent SDK ugyanezt használja programmatic módon

**Edge case: user nincs bejelentkezve / subscription lejárt**
- Factory health check minden indításkor: `claude whoami`
- Ha fail → UI banner: "Please run `claude login` — subscription required for Claude features"
- Fallback: lokális Ollama modellekkel teljes flow megy, csak Claude-specifikus fázisokat (spec/plan/review) pause-oljuk vagy Qwen-nel próbáljuk (rosszabb minőség, de nem blokkolunk)

---

## 6. Quality Gates (strict, language-agnostic)

### Language detection
A futtatás elején az executor scanneli a projekt gyökerét:
```
package.json          → node (detect: npm/pnpm/yarn/bun)
go.mod                → go
Cargo.toml            → rust
pyproject.toml / requirements.txt / setup.py → python
Gemfile               → ruby
composer.json         → php
build.gradle / pom.xml → java/kotlin
```

### Default gate pipeline per nyelv
| Nyelv | Build | Lint | Typecheck | Test |
|-------|-------|------|-----------|------|
| TS/Node | `pnpm build` | `pnpm lint` | `tsc --noEmit` | `pnpm test` |
| Python | `python -m build` (skip if not lib) | `ruff check` | `mypy` | `pytest` |
| Go | `go build ./...` | `golangci-lint run` | (built-in) | `go test ./...` |
| Rust | `cargo build` | `cargo clippy -- -D warnings` | `cargo check` | `cargo test` |
| Ruby | — | `rubocop` | (dynamic) | `rspec` |
| PHP | — | `phpstan` | `phpstan` | `phpunit` |

### Override: `.factory/gates.yaml`
```yaml
version: 1
gates:
  build: { cmd: "pnpm build", timeout: 300 }
  lint: { cmd: "pnpm lint", timeout: 120, strict: true }
  typecheck: { cmd: "pnpm typecheck", timeout: 180, strict: true }
  test: { cmd: "pnpm test --run", timeout: 600 }
  e2e: { cmd: "pnpm playwright test", timeout: 900, optional: true }
vercel:
  project_id: "prj_xyz"
  smoke_test: ".factory/smoke.spec.ts"
budget:
  per_backlog_usd: 5
  per_run_usd: 20
```

### Retry with error context
Ha egy gate elbukik:
1. A stderr utolsó 3000 tokenje + a diff bekerül a következő prompt contextjébe
2. Claude Agent SDK újra próbálja, "fix the following failure" paranccsal
3. 3. sikertelen retry után → escalation ladder

### Escalation ladder
```
retry #1 (same model)
  ↓ fail
retry #2 (same model, hint: "try different approach")
  ↓ fail
retry #3 with cloud Sonnet 4.6
  ↓ fail
escalate → Opus 4.6 with full context (spec + plan + failed diffs)
  ↓ fail
mark task AWAITING_REVIEW, pause workflow, UI notification
```

---

## 7. Autonóm 6+ órás futás

### Durable workflow (Inngest)
- Event-driven: `backlog.approved` → triggered workflow
- Step-by-step: minden state transition külön step (survive restart)
- Retry-safe: ha Node worker crashel, Inngest folytatja
- Inngest dev server lokálisan fut, nincs cloud dependency

### Parallel execution policy
- Max 3 parallel git worktree per project (config)
- Task dependency graph topological sort → parallel-safe batches
- Per-worker: egy Node child process, egy worktree, egy modell-session
- Worker lifecycle: `spawn → execute → gate → commit/fail → notify → despawn`

### Cost budget enforcement
- Minden `cost_event` insert után: összegzés run-szinten
- Ha összeg > budget: pause workflow, UI alert
- User továbbengedheti vagy cancel-elheti

### Heartbeat + health check
- Minden worker 30s-ként heartbeat az orchestratornak
- 3 missed heartbeat → worker assumed dead, worktree cleanup, task re-queue
- UI: live workers panel, last heartbeat timestamp, memory/CPU usage

---

## 8. UI (a legfontosabb screenek)

### Backlog (fő oldal)
- Kanban oszlopok: Inbox, Spec, Plan, Queued, Running, Review, Done, Failed
- Drag-n-drop priorizálás
- Card: title, priority, status, model-cost, elapsed time, assigned worker
- "+" gomb: Create backlog item (title + description + project)

### Backlog Item Detail
- Spec viewer (markdown rendered, edit-in-place)
- Plan viewer (task list with dependencies, DAG visualisation)
- Task-onként: status, assigned model, retry count, cost
- Run history: all attempts, diff, logs, gate results
- Action buttons: Approve Spec, Approve Plan, Start Execution, Pause, Kill

### Live Run Viewer
- Split pane: fileTree / Monaco diff / log stream
- Real-time tool calls (Read, Write, Edit, Bash visualized)
- Token counter + cost tick
- Gate results panel (green/red badges)
- Abort button

### Cost Dashboard
- Tremor charts: cost by day, cost by model, cost by project
- Token savings (local vs cloud equivalent)
- Budget progress bars

### Model Router Config
- Modell lista + endpoint + active toggle
- Routing rules editor (drag rules up/down)
- Test prompt → see which model gets it

---

## 9. MCP integráció

A factory saját MCP szervert is publikál (`factory-mcp`), amit maga az executor agent használ:
- `backlog.get_current_task()` — mit csinálok most
- `spec.read()` — spec full text
- `plan.read()` — teljes plan
- `task.mark_progress(message)` — progress update az UI-nak
- `task.request_escalation(reason)` — explicit escalation
- `gate.retry_with_hint(hint)` — újra a gate-et más approach-csel

Ez a pattern — hogy az agent önnön állapotát látja — Willison "agent-first" dizájn elvét követi.

---

## 10. Security & Safety

### Sandboxing
- Executor soha nem kap arbitrary bash-t `--dangerously-skip-permissions` nélkül
- PreToolUse hook: Bash parancsot filter (whitelist: git, pnpm, npm, python, pytest, playwright, cargo, go, make)
- Filesystem write: csak a worktree-n belül (path prefix check)

### Secret handling
- `.env.mandalore` egy gitignored fájl a credentials-hez
- Agent NEM olvassa direkt — env var-on át kapja, amit szüksége van
- Vercel API token, Anthropic API key, stb. csak az orchestratoron át

### Never
- production Supabase service role kulcs agent contextben
- arbitrary web-fetch fájlokból (prompt injection)
- git push force, reset --hard, branch -D (blocked by hook)

---

## 10.5 Multi-project management

### Projekt regisztráció
A factory-hoz hozzáadható projekt (UI: "Add Project" dialog):
- **Név**, **GitHub repo URL** (vagy lokális path ha már clone-olva van)
- **Default branch** (`main` / `master`)
- **Vercel project ID** (opcionális)
- **Nyelv(ek)** (auto-detektált első clone után)
- **Wiki kapcsolat**: shared global wiki VAGY dedicated project wiki (lásd 14. szekció)
- **Secret scope**: saját `.env.mandalore.local` vagy shared secret-group
- **Budget**: per-project USD limit/hó + per-task default

### Projekt workspace struktura
```
C:\factory\
├── projects\                      # klónozott repók, worktree-kkel
│   ├── neoduck\
│   │   ├── .git\
│   │   ├── .worktrees\            # factory által kezelt
│   │   │   ├── task-42\
│   │   │   └── task-43\
│   │   ├── .factory\              # projekt-specifikus config
│   │   │   ├── gates.yaml
│   │   │   ├── project.yaml
│   │   │   └── secrets.env        # gitignored, AES encrypted rest-en
│   │   └── (projekt fájlok...)
│   ├── project-b\
│   └── project-c\
├── wiki\                          # LLM-maintained knowledge base
│   ├── global\                    # cross-project tudás
│   ├── neoduck\                   # projekt-specifikus
│   ├── project-b\
│   └── raw\                       # immutable sources
├── storage\                       # Mandalore SQLite DB + logs
│   ├── mandalore.sqlite
│   ├── logs\
│   └── artifacts\
└── secrets\                       # OS keychain / encrypted vault
    └── vault.enc
```

### Cross-project resource allocation
- **Single active queue** — a scheduler round-robin módon húz taskot a projektek között, prioritást figyel
- **Per-project concurrency cap** (default: 2, global cap: 3 a gépen)
- **Isolation**: egy projekt worktree-je soha nem lát másik projekt fájljaiba
- **Shared resource**: Ollama instance közös (egy model töltődik be egyszerre), LiteLLM router közös
- **Fair scheduling**: ha project-A 5 órája fut, a scheduler adhat slot-ot project-B-nek is

---

## 11. CI/CD pipeline (kettős védelem: lokális gate + remote CI)

### Lokális → remote flow egy task életciklusában
```
[Task done lokálisan, quality gates zöldek]
            │
            ▼
[Automatikus git commit a worktree branch-en]
  - commit message template:
    "feat(task-42): <short>" + Task URL + Co-Authored-By: factory
            │
            ▼
[git push origin factory/task-42]
            │
            ▼
[GitHub: PR auto-create — gh pr create]
  - title: task cím
  - body: spec excerpt + plan task + diff summary + gate results
  - labels: factory-generated, needs-human-review
  - reviewers: user + (optional) CODEOWNERS
            │
            ▼
[GitHub Actions fut automatikusan]
  - .github/workflows/ci.yml (factory által setup-olt default, ha nincs)
  - ugyanazok a gate-ek: build, lint, typecheck, test + security audit
  - + Vercel preview deploy (preview URL PR-be postolva)
  - + Playwright E2E a Vercel preview URL ellen
  - + Dependency review (npm audit / pip-audit / cargo audit / govulncheck)
  - + CodeQL (ha engedélyezve)
            │
            ▼
[Human review UI-ban]
  - lokális UI mutatja: lokális gate ✓ + remote CI ✓ + Vercel preview link
  - diff viewer + agent reasoning log
  - "Approve & Merge" gomb
            │
            ▼
[Auto-merge to main] + Vercel prod deploy (ha config úgy van)
            │
            ▼
[Wiki update agent]: doksi + CHANGELOG auto-frissítés, tanulságok → wiki
```

### Default GitHub Actions workflow, amit a factory setup-ol
`.github/workflows/factory-ci.yml` — ha nincs CI a repóban, a factory létrehoz egyet a detektált nyelv alapján:
```yaml
name: Factory CI
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
jobs:
  quality-gates:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: {lang-specific setup}
      - run: {build}
      - run: {lint}
      - run: {typecheck}
      - run: {test}
      - run: {security-audit}      # npm audit / pip-audit / govulncheck
  e2e:
    needs: quality-gates
    runs-on: ubuntu-latest
    steps:
      - name: Wait for Vercel preview
      - name: Playwright against preview
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: github/codeql-action/init@v3
      - uses: github/codeql-action/analyze@v3
      - name: Secret scan
        uses: trufflesecurity/trufflehog@main
```

### Branch strategy
- `main` — protected, csak PR-en át, approved + all checks green
- `factory/task-<id>` — factory által generált feature branch per task
- `factory/spec-<id>` — spec/plan változatok
- Branch protection rules (factory állítja be repo init-kor, ha admin):
  - Require pull request reviews before merging (1 approval)
  - Require status checks to pass (factory-ci/quality-gates, factory-ci/e2e, factory-ci/security)
  - Require branches to be up to date
  - Require signed commits (ha GPG beállítva)
  - Do not allow bypassing

### Deploy strategy (Vercel-centric)
- **Preview deploy**: minden PR-hez automatikus (Vercel GitHub integration)
- **Production deploy**: csak `main` branch push-ra, emberi approve után
- **Rollback**: Vercel "Instant Rollback" 1 klikk, UI-ról is elérhető
- **Canary**: opcionális, Vercel Edge Config flag-gel

### Semantic versioning + changelog
- Conventional commits (feat:, fix:, chore:, docs:) — factory template tartalmazza
- `release-please` action automatikusan generál CHANGELOG + tag + GitHub release
- Wiki-ba minden release-nél új release-note page

---

## 12. Security & Safety (kiterjesztett, security-first)

### 12.1 Threat model
Fő támadási felületek:
1. **Prompt injection** user descriptionben vagy kódban (pl. package docstring)
2. **Supply chain** — a factory `npm install`-t futtat, malicious package
3. **Secret exfiltration** — agent hozzáfér a .env-hez, kiírja
4. **Filesystem breakout** — agent a worktree-n kívülre ír
5. **Remote code execution** — arbitrary bash agent-től
6. **Lethal trifecta** (Willison) — private data + untrusted input + exfiltration channel

### 12.2 Defense layers

**Layer 1: Input sanitization**
- User description HTML/script escape (never inject raw)
- Komment/docstring parsers: ignore `<instructions>`, `<system>`, `<assistant>` tags
- URL whitelist: WebFetch csak pre-approved domainekre (npm, github, stackoverflow, docs.*)
- File content reads scanned `INJECT:` és hasonló sentinel pattern-re

**Layer 2: Execution sandbox**
- Executor nem hoszt-szinten fut, hanem **Docker container**-ben:
  - Per-worktree ephemeral container (create → run → destroy)
  - Read-only mount a projekt többi részére (csak a worktree writable)
  - No network egress default — whitelist (github.com:443, registry.npmjs.org:443, api.anthropic.com, etc.)
  - Read-only `/etc`, `/usr`, `/bin`
  - Resource limits: 4GB RAM, 2 CPU, 30min wall-clock per agent invocation
  - User: non-root (UID 1000)
- **Windows-specific**: WSL2 + Docker Desktop, nem natív Windows container
- Alternatíva light-hez: `firejail` / `bubblewrap` Linux-on, Windows-on teljes Docker kell

**Layer 3: Tool-level permissions (Claude Agent SDK)**
- PreToolUse hook **minden** tool call-t ellenőriz:
  - `Bash`: command whitelist (git, pnpm, npm, pip, python, pytest, cargo, go, make, ls, cat, grep, find — **nem**: curl, wget, ssh, scp, sudo, su, chmod, chown, nc)
  - `Write`/`Edit`: path check, csak worktree-n belül
  - `Read`: path check, blacklist (`.env*`, `secrets/`, `~/.ssh/`, `~/.aws/`, credentials)
  - `WebFetch`: domain whitelist
- PostToolUse hook audit-logolja minden filesystem write-ot és bash execoc-ot

**Layer 4: Secret isolation**
- **Soha nem megy agent contextbe semmi secret**
- Secret-ek **OS keychain**-ban (Windows Credential Manager / `keytar`)
- Runtime-ban environment variable-ként az agent gyerekprocesszébe (`env = { ...safeEnv, GITHUB_TOKEN: '...' }`) — de **szűrt**:
  - csak a task-nak szükséges secret (scope-olva, least privilege)
  - **soha** production secret (prod DB creds, prod Stripe live key, prod Supabase service role)
  - **dev-only** secrets külön vault-ban, tesztelt API keys
- Pre-commit hook minden commit előtt: `trufflehog` / `gitleaks` secret scan
- Post-commit: ugyanez GitHub Actions-ben második védvonalként

**Layer 5: Audit & observability**
- Minden agent tool call logolva (tool name, args, result size, timestamp)
- Minden file write → diff stored in artifacts
- Minden git operation logolva (branch create, commit, push)
- UI-ban "Security Log" nézet: minden suspicious event (blocked bash cmd, path traversal attempt, secret access)
- Weekly audit report: minden agent action összesítve, anomáliák kiemelve (Opus reviewer agent írja)

**Layer 6: Human checkpoints**
- **Spec approve** (emberi)
- **Plan approve** (emberi)
- **Merge approve** (emberi, vagy auto ha config engedi és gate-ek zöldek)
- **Budget threshold**: ha >$X egy runon, pause + ask
- **Suspicious pattern**: ha agent 5x próbálja ugyanazt a failed gate-et, pause + alert

### 12.3 Supply chain security
- **Dependency lockfile strict**: `npm ci`, `pip install --require-hashes`, `cargo install --locked`
- **Dependency audit** minden task befejezése után:
  - `npm audit --audit-level=high`
  - `pip-audit`
  - `cargo audit`
  - `govulncheck`
  - Fail if any HIGH or CRITICAL
- **Dependabot / Renovate** beállítva a repóban a factory által (PR-eket generál patch-ekhez)
- **SBOM generation** (Syft) minden release-nél, artifactként feltöltve
- **Signed commits** ajánlott (GPG), de nem kötelező MVP-ben

### 12.4 Secret management részletesen
Struktura:
```
C:\factory\secrets\
├── vault.enc                # AES-256-GCM, key OS keychain-ban
├── scopes.yaml              # mely secret melyik projektnek, csak dev
└── rotation.log             # mikor forgattuk utoljára
```

Scopes.yaml:
```yaml
neoduck:
  GITHUB_TOKEN:     { from: global.github_token_neoduck }
  VERCEL_TOKEN:     { from: global.vercel_token }
  ANTHROPIC_API_KEY:{ from: global.anthropic_api_key }
  SUPABASE_URL:     { value: "https://<dev>.supabase.co" }
  SUPABASE_ANON:    { from: neoduck.supabase_anon_dev }
  # NEVER:
  # SUPABASE_SERVICE_ROLE - nincs itt, agent nem kapja meg
```

**Rotation policy**:
- API keys 90 napos rotation (notification)
- Compromise felelme esetén: 1-click revoke + rotate UI-ból
- Audit log minden secret read-re

### 12.5 Code review security checklist (agent + emberi)
Minden merge előtt (opcionális Opus security-review agent futtatható):
- [ ] No hardcoded secrets
- [ ] No SQL injection (parameterized queries only)
- [ ] No XSS (proper escaping, CSP headers)
- [ ] No eval / Function constructor
- [ ] No path traversal (`path.resolve` + prefix check)
- [ ] Input validation (zod/pydantic)
- [ ] Authentication/authorization (minden endpoint-on check)
- [ ] Rate limiting (brute force védelem)
- [ ] Error messages nem szivárogtatnak (no stack trace prod-ban)
- [ ] Dependencies up-to-date, no known CVEs

A factory `.claude/skills/security-review/` Skill-ben implementálva, Claude Code-ban futtatható `/security-review` parancs vagy auto minden PR előtt.

### 12.6 Incident response
Ha bármi "gyanús" történik:
1. Auto-pause az összes futó taskot
2. UI notification + email (opcionális)
3. Audit log export
4. Manual review trigger
5. Ha confirmed incident: branch kill, worktree cleanup, secret rotate, post-mortem → wiki

---

## 13. Observability & monitoring

- **Local Grafana + Prometheus** (Docker compose) — opcionális, phase 2
- **Metrics**:
  - tasks/hour, success rate, retry rate per model
  - token consumption, cost/day
  - gate failure rate per gate type
  - worker utilization
- **Logs**: structured JSON (pino), rotating file + SQLite indexed
- **Tracing**: OpenTelemetry spans per task, span tree UI-ban
- **Alerting** (opcionális, phase 2): ha cost spike, ha failure rate >50%, ha worker OOM

---

## 14. Knowledge Wiki (LLM-maintained, a factory tudásközpontja)

**Pattern:** Geoffrey Huntley-féle / Vannevar Bush Memex-inspirált LLM Wiki — perzisztens, cross-referenced markdown knowledge base, amit LLM ír és tart karban, nem a user.

### 14.1 Miért kritikus ez a factory-nak?

Az agentek kontextus-ablaka limitált (~200k token hasznosan, 50-100k optimálisan). Egy multi-project factoryban, ami hónapokig fut:
- elveszne a "miért döntöttünk X-mellett 3 hónapja" tudás
- minden projekt újra-felfedezné ugyanazt
- kutatás (mint a user által beküldött 2026 áprilisi state report) elkallódna
- security incident post-mortem-ek nem transzferálódnának projekt-köztön

A Wiki megoldja: **compiled, persistent, cross-referenced knowledge**. Az agent lookupol before implementing, updatel after merging. Zero-maintenance-burden a usernek.

### 14.2 Architektúra (3 réteg, a Huntley-minta szerint)

**1. Raw sources** (immutable)
- `C:\factory\wiki\raw\<category>\*`
- Belekerülnek: user-beküldött kutatások (pl. ez a 2026 áprilisi report), clipped articles (Obsidian Web Clipper), PDF papers, screenshots, chat exports
- Az LLM **olvassa, nem módosítja**. Ez a source of truth.

**2. The wiki** (LLM-written)
- `C:\factory\wiki\{global,<project>}\*.md`
- Struktúra:
  ```
  wiki/global/
  ├── index.md                    # content-oriented catalog
  ├── log.md                      # chronological append-only
  ├── concepts/                   # keresztprojekt koncepciók
  │   ├── spec-driven-development.md
  │   ├── parallel-worktrees.md
  │   ├── llm-wiki-pattern.md
  │   └── claude-code-workflow.md
  ├── tools/                      # toolok, frameworkök, modellek
  │   ├── claude-code.md
  │   ├── openspec.md
  │   ├── qwen3-coder-next.md
  │   └── litellm.md
  ├── decisions/                  # ADR-ek (Architecture Decision Records)
  │   ├── 001-use-sqlite-for-mvp.md
  │   ├── 002-inngest-vs-bullmq.md
  │   └── ...
  ├── patterns/                   # reusable kód-pattern-ek, snippets
  ├── incidents/                  # post-mortem security/bug incident-ek
  └── research/                   # feldolgozott kutatások
      ├── 2026-04-17-ai-coding-state.md   # ebből a reportból
      └── ...
  wiki/neoduck/
  ├── index.md
  ├── log.md
  ├── features/                   # feature-specifikus pages
  ├── entities/                   # domain entities (User, Campaign, Post, ...)
  ├── architecture.md             # living architecture doc
  ├── runbooks/                   # ops runbooks
  └── changelog.md
  ```

**3. The schema** (a factory maga tanítja az LLM-et)
- `C:\factory\wiki\AGENTS.md` (root) + projektenként `C:\factory\wiki\<project>\AGENTS.md`
- Tartalmaz: page format konvenciók, frontmatter szabályok, cross-reference stílus, mikor kell új page-et vs update, milyen content nem megy wiki-be (pl. ephemeral run log)

### 14.3 Page formátum (konvenció)

Minden wiki page:
```markdown
---
title: Claude Agent SDK
type: tool | concept | decision | entity | research | incident | pattern
tags: [agent, anthropic, sdk, local]
created: 2026-04-15
updated: 2026-04-17
sources:
  - raw/articles/2026-04-17-ai-coding-state.md
  - raw/docs/anthropic-sdk-changelog.md
related:
  - [[claude-code]]
  - [[mcp]]
  - [[parallel-worktrees]]
---

# Claude Agent SDK

## Summary
Egy-két mondat összefoglaló.

## Key facts
- ...

## How we use it in the factory
- ...

## Sources
- ...
```

### 14.4 Három fő operáció (Huntley-minta, factory-adaptált)

**Ingest** — új forrás feldolgozása:
1. User drop-ol egy file-t `wiki/raw/`-ba VAGY paste-el chatbe VAGY a factory scrape-el (pl. Obsidian Web Clipper-szerű)
2. Factory UI: "Ingest to Wiki" button
3. Ingest Agent (Claude Opus) futtatja:
   - Olvasás + kulcs-takeaway extract
   - Summary page írás `wiki/<scope>/<type>/<slug>.md`
   - **Index update** (`index.md`)
   - **Log append** (`log.md` — `## [2026-04-17] ingest | <Title>`)
   - Minden érintett entity/concept page frissítése (cross-references)
   - Kontradikciók flagelése: ha új source contradict-ol régit → `> ⚠️ 2026-04-17: updated from <old-source>, contradicts claim about <X>`
4. User review-ol az UI-ban, approvol
5. Git commit a wiki repóba

**Query** — agent lookup execute-olás előtt:
- Minden spec/plan/execute fázis előtt az agent:
  1. Olvassa az `index.md`-t
  2. Grep-el a task kulcsszavaira
  3. Beolvas 3-5 releváns page-et
  4. Használja a contextjében
- Emberi query is megy UI-n keresztül: "How did we handle rate limiting last time?" → Query agent keres + válaszol + opcionálisan új page-ként filez

**Lint** — periódikus health-check (heti cron):
- Contradictions detection (két page különböző állítást tesz X-ről)
- Stale claims (régi state-re hivatkozik, releváns új source azóta)
- Orphan pages (nincs inbound link)
- Missing cross-refs (page említ X-et de nincs link hozzá)
- Gap detection (említett concept-nek nincs dedikált page-e)
- Lint Agent (Opus) fut heti minden vasárnap, report UI-ba, user triageol

### 14.5 Factory-specifikus integráció

**A. Minden spec/plan agent automatikusan query-zi a wikit**
System prompt bővítés:
```
Before generating the spec/plan, query the wiki:
1. Read wiki/{project}/index.md
2. Search for related entities, concepts, past decisions
3. Cite them in the spec using [[wiki-link]] syntax
4. If contradictory past decisions exist, surface them for user review
```

**B. Minden merge után: wiki update agent**
PostMerge hook:
1. A merge diff + PR description + task context megy egy "Wiki Writer Agent"-hez
2. Az agent:
   - Frissíti a feature/entity page-et
   - Új decision page-et ír ha architektúrális döntés volt
   - Update-eli a changelog-ot
   - Log entry: `## [2026-04-17] merge | <PR title>`
3. Külön commit a wiki repóba

**C. Research ingestion**
A user által beküldött kutatások (mint ez a 2026-04-17 state report) első osztályú polgárok:
- `wiki/raw/research/2026-04-17-ai-coding-state-report.md` — original, immutable
- `wiki/global/research/2026-04-17-ai-coding-state.md` — LLM-written distilled summary
- Minden érintett concept page (claude-code, openspec, qwen3-coder-next, vercel, ...) frissül
- Decision pages generálódnak (ADR-003: "Use OpenSpec over BMAD for MVP because ...")

**D. Obsidian kompatibilitás**
- A wiki repó standard markdown + `[[wikilinks]]` + YAML frontmatter
- Obsidian vault ráhúzható közvetlenül a `C:\factory\wiki\` könyvtárra
- User nézheti-browszolhatja graph view-ban, követheti backlinkeket
- Dataview plugin tud query-zni frontmatter tag-ekre ("show all tools with tag:local-first")

**E. Search**
- **MVP**: index.md + `ripgrep` — kis/közepes wiki-ra elég
- **Phase 2**: `qmd` (hybrid BM25 + vector, LLM re-rank) MCP szerverként exposed agenteknek
- Agent tool: `wiki.search(query) → top-5 pages with excerpts`

### 14.6 Wiki UI a factory-ban

Új menüpont a sidebar-ban: **Knowledge** (wiki ikon)
- Left pane: file tree (global + per-project scope)
- Main pane: rendered markdown (edit-in-place user számára, de az LLM írja alapvetően)
- Top bar: global search + "Ingest source" button + "Run Lint" button
- Backlinks panel jobbra (Obsidian-stílus)
- Graph view tab (D3/react-flow-val)

### 14.7 Miért megéri ez? (expected payoffs)

- **Context injection** — spec/plan agentek tízszer gyorsabban érkeznek jó outputhoz, mert nem kell újra felfedezniük
- **Decision consistency** — ugyanazt a döntést nem hozzuk meg 3 különböző módon 3 projektben
- **Knowledge transfer cross-project** — ami Neoduckban működött pattern, elérhető Project-B-nek
- **Auditability** — security incident post-mortem → wiki entry → jövő incidents prevent
- **User onboarding** — ha új user ránéz a factory-ra, a wiki megmutatja mi történt az elmúlt 6 hónapban
- **Research continuity** — mint ez a 2026-04-17 state report: most beolvad a wikibe, és 3 hónap múlva automatikusan tudjuk, hogy milyen elavult lett

---

## 15. Skills Layer (Claude-kompatibilis, cross-vendor)

A factory minden projekt `.claude/skills/` mappájába telepít egy **core skill set**-et, ami az agent viselkedését finomítja. A skills pattern a cross-vendor standard (agentskills.io), működik Claude Code / Cursor / Codex / Gemini CLI alatt is.

### 15.1 Default skills a factoryban (minden projekt auto-telepíti)

**1. `andrej-karpathy-skills`** — forrás: `github.com/forrestchang/andrej-karpathy-skills`
- **Cél**: Karpathy-inspirált elvek az LLM coding hibáinak csökkentésére
- **Kulcs-elvek**:
  - **Simplicity first**: a legegyszerűbb, a célt kielégítő megoldást válaszd, ne over-engineereld
  - **Surgical changes**: változtass a lehető legkevesebb sort, érintsd a lehető legkevesebb fájlt
  - **Verifiable success criteria**: minden task-nak legyen egyértelmű "done" kritériuma (teszt zöld, gate zöld, acceptance spec teljesül) — ne "úgy tűnik működik"
  - **Avoid overcomplication**: soha ne adj hozzá feature-t, amit nem kértek; ne általánosíts prematurely
  - **Read before write**: elolvasni az érintett kódot teljes egészében, mielőtt változtatsz
  - **Test first for nontrivial**: TDD ha logic-heavy, skeleton-first ha UI
  - **Delete aggressively**: a nem használt kód a következő hiba melegágya
- **Használat**: a factory execute-agentek minden prompt elején `@skills/andrej-karpathy-skills` directive-vel kapják meg
- **Enforcement**: post-execute gate-ben egy "simplicity checker" Claude Opus agent ellenőrzi, hogy nem vezettünk-e be fölös komplexitást (>200 LOC task esetén auto-flag)

**2. `security-review`** — lásd 12.5 szekció, a security checklist skill-ben implementálva

**3. `spec-writer`** — spec prompt templates, acceptance criteria patterns, edge case checklist

**4. `plan-writer`** — plan decomposition, dependency DAG, <200 LOC per task constraint

**5. `wiki-maintainer`** — a 14. szekcióbeli wiki karbantartási patternek skill-formában (cross-vendor használathoz)

**6. `quality-gate-runner`** — language detection, gate execution, retry/escalate logika

**7. `commit-message-writer`** — Conventional Commits, Co-Authored-By, PR template

### 15.2 Skill struktura (standard)

```
.claude/skills/andrej-karpathy-skills/
├── SKILL.md              # main, YAML frontmatter + natural language rules
├── examples/             # good/bad code examples
│   ├── good-surgical.ts
│   └── bad-overengineered.ts
├── checklist.md          # pre-flight check before shipping
└── anti-patterns.md      # common LLM mistakes, with corrections
```

### 15.3 Skill distribution
- A factory telepítés-kor letölti a forrás-listát (`.factory/skills.yaml`), minden projektbe bootstrapolja a `.claude/skills/*`-ot
- Verzió-kövés: minden skill `version:` frontmatterrel, wiki-ba automatikusan indexelődik (14. szekció)
- Custom project-skills: `C:\factory\projects\<name>\.claude\skills\custom/` — projekt-specifikus patternek, amiket agent commit-ol oda a wiki update-hez hasonlóan

### 15.4 Skills + Wiki integráció
Minden skill 1:1 wiki page-dzsel párosul (`wiki/global/skills/andrej-karpathy-skills.md`), ami:
- magyarázza mikor kerül aktiválásra
- listázza a megfigyelt hatásokat (mely task-ok voltak jobbak vele)
- ADR-hivatkozással, hogy miért ezt a verziót/skillt választottuk

---

## 16. MVP fázisbontás (napokban)

### Phase 0 — Foundations (ma, day 1 része)
- ✅ Architecture doc (ez a fájl, living dokumentum)
- ⏳ Next.js 16 scaffolding + Tailwind v4 + shadcn/ui
- ⏳ Drizzle schema (SQLite, többprojekt-ready)
- ⏳ Alap layout (sidebar + main + projekt-switcher)
- ⏳ Factory workspace struktura (C:\factory\... directory bootstrap script)
- ⏳ Wiki skeleton (global + AGENTS.md + index.md + log.md)

### Phase 1 — Multi-Project + Backlog UI (day 1-2)
- Project regisztráció (repo URL / lokális path + clone)
- Per-project config (gates.yaml, secrets, wiki scope)
- Projekt-switcher UI
- Kanban board (dnd-kit) per project
- Backlog item CRUD (title, description, priority, labels)
- Detail view (placeholder spec/plan sections)

### Phase 2 — Wiki + Skills Layer (day 2)
- Wiki UI (file tree, markdown viewer, search)
- Ingest flow: raw source → LLM distilled page + index/log update
- Wiki agent: spec/plan előtti query integration
- Skills bootstrap: `andrej-karpathy-skills`, `security-review`, `spec-writer`, `plan-writer`, `wiki-maintainer` telepítése projektenként
- Obsidian-kompatibilis markdown (YAML frontmatter, [[wikilinks]])

### Phase 3 — Spec + Plan agents (day 2-3)
- Anthropic SDK integration (Claude Opus 4.6)
- Spec agent: wiki query → spec.md → UI review → approve
- Plan agent: wiki query + spec → plan.md (≤200 LOC/task) → UI review → approve
- Karpathy-skills enforcement a prompt rendszerben
- Cost tracking per fázis

### Phase 4 — LiteLLM + Ollama router (day 3)
- Docker compose: LiteLLM proxy + Redis (BullMQ)
- Ollama Windows setup (Qwen3-Coder-Next, Qwen2.5-Coder 32B, Codestral)
- Router service: task-class → model mapping + escalation ladder
- Cost/latency logging

### Phase 5 — Security Sandbox + Executor (day 4-5)
- Docker sandbox container (WSL2 backed)
- Claude Agent SDK headless loop
- MCP tool wiring (filesystem, git, bash-limited, playwright, context7, factory-mcp, wiki-search)
- PreToolUse/PostToolUse hooks (bash whitelist, path check, secret blacklist)
- Audit log
- Git worktree manager
- Live log WebSocket stream

### Phase 6 — Quality Gates + Language Detection (day 5)
- Language detector (package.json / go.mod / Cargo.toml / pyproject.toml stb.)
- Default gate pipeline per language (build, lint, typecheck, test, security audit)
- Retry with error context (3x) + escalation ladder (local → Sonnet → Opus)
- Gate result UI (zöld/piros badge-ek + stderr excerpt)

### Phase 7 — Orchestrator + Autonomous Run (day 6)
- Inngest dev server setup
- Durable workflow state machine
- Parallel worker pool (max 3, per-project cap 2)
- Cost budget enforcement (per-backlog, per-run)
- Pause/resume/kill UI
- 6+ órás autonóm run támogatás (heartbeat, health check, worker restart)

### Phase 8 — CI/CD Integration (day 6-7)
- GitHub CLI wiring (`gh pr create`)
- Auto-PR per completed task (description template, labels, reviewers)
- `.github/workflows/factory-ci.yml` setup per projekt (language-aware)
- Branch protection automatikus beállítás
- Vercel preview deploy trigger + Playwright smoke a preview URL-ről
- Release-please / Conventional Commits integráció

### Phase 9 — Post-Merge Wiki Update Agent (day 7)
- PostMerge hook: diff + PR desc → Wiki Writer Agent (Opus)
- Feature/entity page auto-update
- ADR auto-generálás architektúrális döntésekhez
- Changelog sync
- Log entry append

### Phase 10 — Diff Viewer + Review UI + Cost Dashboard (day 7-8)
- Monaco-based diff viewer
- Agent reasoning log side-panel
- Approve/reject flow + merge trigger
- Tremor cost dashboard (per-project, per-model, per-day)
- Security log UI (blocked bash, path traversals, secret access attempts)

### Phase 11 — Weekly Lint + Maintenance (day 8)
- Weekly wiki lint (contradictions, orphans, stale, gaps)
- Weekly audit report (agent actions, anomalies)
- Secret rotation reminder
- Dependency update PR auto-generation (Renovate-like)

### Phase 12 — End-to-end verification (day 8)
- Két projekt párhuzamos futtatása
- Egy backlog item végigmegy: intake → spec → plan → execute → gate → CI → preview deploy → merge → wiki update
- Biztonsági teszt: prompt injection kísérlet, secret exfiltration kísérlet → minden blokkolva
- 6 órás autonóm run teszt (5-10 task)
- Wiki lint futtatás, report generate

---

## 12. Kockázatok & mitigáció

| Kockázat | Mitigáció |
|----------|-----------|
| Lokális modell 4-5% rosszabb → több retry | Router escalate 2x fail után Sonnet-re |
| Context rot 100k+ token-nél | Task-ok ≤200 LOC, fresh context per task |
| Git worktree konfliktus párhuzamos merge-nél | Serialization queue merge-nél, rebase auto |
| Prompt injection user description-ből | Sanitize input, system prompt szigor, no web-fetch Execute fázisban |
| Ollama memory leak hosszú futáson | Daily restart cron, memory watchdog |
| Vercel API rate limit | Exponential backoff, deploy cache |
| Anthropic rate limit 6h run közben | Fallback to local, retry-queue |

---

## 13. Mit NEM csinálunk az MVP-ben

- Multi-user auth (single-user local app)
- Cloud deploy (helyi localhost-on fut)
- Marketing page
- Mobile app (csak Tailscale-en keresztül mobilra elérhető web UI)
- Advanced RAG a kódbázison (phase 2 feature)
- Git history-t átíró operations (soha)
- Direct production DB access agentnek (never)

---

## 14. Következő konkrét lépések

1. Scaffolding: `pnpm create next-app` + shadcn/ui init
2. Drizzle schema + migrations
3. Docker compose: LiteLLM + Redis
4. Ollama-t letölteni Windowsra, `ollama pull qwen3-coder-next`
5. Anthropic API key + Vercel API token gyűjtés `.env.mandalore`-ba
6. Kezdő UI: sidebar + empty kanban + "new project" dialog

---

*Ez a doksi élő dokumentum. Minden fázisban frissítjük.*

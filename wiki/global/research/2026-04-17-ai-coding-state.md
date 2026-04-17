---
title: "2026-04 AI Coding Industry State Report (distilled)"
type: research
tags: [industry-state, ai-coding, agents, spec-driven, 2026]
created: 2026-04-17
updated: 2026-04-17
sources:
  - raw/research/2026-04-17-ai-coding-state-report.md
related:
  - [[claude-code]]
  - [[claude-agent-sdk]]
  - [[openspec]]
  - [[spec-kit]]
  - [[bmad-method]]
  - [[kiro]]
  - [[qwen3-coder-next]]
  - [[litellm]]
  - [[ollama]]
  - [[mcp]]
  - [[skills-pattern]]
  - [[shadcn-ui]]
  - [[vercel]]
  - [[supabase]]
  - [[agents-md]]
  - [[parallel-worktrees]]
  - [[ralph-loop]]
  - [[karpathy-guidelines]]
version: 1
---

# 2026-04 AI Coding Industry State Report (distilled)

## TL;DR

Az iparág inflexiós pontja 2025. nov. – 2026. feb. volt. A vibe-coding → **spec-driven development + agentic engineering** mainstream-é vált. Claude Code + Codex + Cursor lead, cloud-async runtime table-stakes. Mainstream stack: Next.js App Router + Supabase + Tailwind v4 + shadcn/ui + Vercel, plus MCP + Skills cross-vendor standardek. Hibrid cloud+lokális (70/30) az "indie-pro" norma. Qwen3-Coder-Next a lokális király, Claude Pro Max subscription flat-rate az optimális cloud access.

## Kulcs-megállapítások

### Metodológia (Spec-Driven Development)
- Karpathy februárban visszavonta a vibe codingot mint professzionális munkamódszert, "agentic engineering"-et javasol
- [[spec-kit]] (GitHub) mainstream, de verbose
- [[openspec]] a könnyű brownfield-first alternatíva — delta-specek a killer feature
- [[kiro]] (AWS) nagy, strukturált projektekhez; Fowler kritikája: overkill kis bugokhoz
- [[bmad-method]] leggazdagabb agent-csapat metafora, de learning curve

### Agentek
- **Claude Code** (Max $100/hó): 14h autonóm horizon (Opus 4.6), legerősebb SDK + ecosystem
- **OpenAI Codex** (Pro $20/hó): GPT-5.3 Codex legerősebb coding modell (85% SWE-bench)
- **Cursor**: IDE UX + Bugbot + multi-model, Composer 2
- **Devin, Factory, Replit, Jules, GitHub Copilot** — mind cloud-async képes, de niche
- Gyakorlati kombó indie-nek: **Claude Code Max + Codex Pro**

### Local models
- **Qwen3-Coder-Next** (80B/3B active MoE, Apache 2.0) — jelenlegi open-weight SWE-bench király
- **DeepSeek V3.2** — algoritmikus/math heavy, LiveCodeBench vezet
- **Qwen 2.5 Coder 32B** — frontend/Tailwind/shadcn érett klasszikus
- **Codestral 25.12** — FIM autocomplete, 16GB VRAM sweet spot

### Tooling & Standards
- **[[agents-md]]** Thoughtworks Radar "Adopt/Trial", LF felügyelet alatt
- **[[mcp]]** Linux Foundation, 97M havi SDK letöltés. 52% remote MCP halott — stdio preferált.
- **[[skills-pattern]]** (Anthropic okt.) cross-vendor standard januárra
- **[[litellm]]** router de-facto, Ollama/Claude/OpenAI unified endpoint
- **[[ollama]]** lokális runnerek közül dev-standard

### Stack (mainstream konvergencia)
- **Frontend**: Next.js 16 App Router + React 19 + Tailwind v4 + shadcn/ui (CLI v4)
- **Backend**: TypeScript strict + Drizzle + Supabase (pgvector, branching, MCP)
- **Deploy**: Vercel (Fluid Compute, 85% cost drop agenteknek)
- **Secondary**: Upstash Redis, Polar.sh (MoR), PostHog, Plausible

### Workflow
- **[[parallel-worktrees]]** default (2025. ápr. Steve Yegge, mainstream 2026-ra)
- Tooling: claude-squad, Crystal/Nimbalyst, Conductor.build, Vibe Kanban
- **[[ralph-loop]]** (Huntley) virális, greenfield-ben 3x throughput
- **TDD kötelező**, nem opcionális (Kent Beck figyelmeztetés: LLM-ek törlik a teszteket passed-hez)

### Security & Risks
- **Lethal trifecta** (Willison): private data + untrusted input + exfiltration
- Supabase MCP Cursor data breach (2025. máj.) — privilegált service role + user support ticket input
- CVE-2025-6514 (mcp-remote RCE), CVE-2025-49596 (MCP Inspector)
- OWASP LLM Top 10 for Agentic Apps (2025. dec.)
- Mitigation: human-in-the-loop, sanitization, least privilege, Docker sandbox

### Benchmark reality check
- 80%+ SWE-bench Verified → 40-60% SWE-Bench Pro (uncontaminated)
- METR: Opus 4.6 50% completion horizon ~14h (iparági csúcs)
- Context rot: U-shaped attention, performance drops before window overflow (Chroma)

### Hibrid workflow norma (indie pro)
- Reggel 80% lokális (Ollama + Qwen3 + Cline)
- Délután 50/50 (parallel worktrees, egyik Claude cloud, másik lokális)
- Este batch (overnight Mac Mini / home server + lokális)
- MINDIG cloud: security audit, multi-file architektúra, magas-presztízs debug
- MINDIG lokális: privát ügyfél data, autocomplete, unit teszt, commit message

## Factory implikációk

1. ✅ **Spec + Plan Opus-szal** (nem local) — benchmark gap nagy itt
2. ✅ **Execute Qwen3-Coder-Next default**, escalate to Sonnet
3. ✅ **[[claude-code]]** CLI mint transport, Max subscription (nem API) — lásd ADR kötelezően
4. ✅ **Parallel worktrees** (max 3) beépítve
5. ✅ **MCP stdio preferált** (remote 52% halott)
6. ✅ **Skills cross-vendor** standard — [[karpathy-guidelines]] first
7. ✅ **Security-first**: lethal trifecta mitigáció a design-ban
8. ✅ **Wiki pattern** (ez a file) — compound knowledge
9. ⚠️ **Benchmarkokat ne vegyük készpénznek** — saját project success rate-et mérjünk
10. ⚠️ **Human-in-the-loop** minden spec/plan/merge-nél

## Sources

- `raw/research/2026-04-17-ai-coding-state-report.md` — user által beküldött teljes report

## Lint notes (TODO wiki agent)

A report által említett, de még nem létrehozott wiki page-ek:
- [[claude-code]], [[claude-agent-sdk]], [[openspec]], [[spec-kit]], [[bmad-method]], [[kiro]]
- [[qwen3-coder-next]], [[litellm]], [[ollama]], [[shadcn-ui]], [[vercel]], [[supabase]]
- [[mcp]], [[agents-md]], [[skills-pattern]], [[parallel-worktrees]], [[ralph-loop]]
- [[deepseek-v3]], [[codestral]], [[cursor]], [[cline]]

Ezeket a Wiki Writer agent létrehozza ingest-kor amikor külön deep-dive érkezik. Most placeholder [[links]] maradnak, ami az index.md-ben listázódik majd.

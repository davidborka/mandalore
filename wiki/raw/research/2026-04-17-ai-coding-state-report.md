# RAW: 2026-04-17 AI Coding Industry State Report

> **IMMUTABLE** — this is the original research dump from the user. LLM agents MUST NOT modify this file. Read-only source for the distilled summary at `wiki/global/research/2026-04-17-ai-coding-state.md`.

**Ingested:** 2026-04-17
**Submitted by:** David (david0borka@gmail.com)
**Context:** Reports on the 2026 April industry state of autonomous AI-driven full-stack development; foundation for the AutoCodeFactory architecture decisions.

---

## Autonóm AI-vezérelt full-stack fejlesztés helyzete 2026 áprilisában

A szoftverfejlesztés valódi inflexiós pontja 2025 novembere–2026 februárja között zajlott le: a coding agentek „alig működtek decemberig, utána alapvetően működnek" (Karpathy, 2026. feb.), és a professzionális munkafolyamat explicit módon átment a „vibe coding"-on. A jelenlegi mainstream a spec-driven development + agentic engineering hibridje, ahol strukturált specifikációk (Spec Kit, OpenSpec, BMAD, Kiro) vezérlik a parallel futó cloud agenteket (Claude Code, Codex, Cursor, Devin), melyek `AGENTS.md` + MCP + Skills protokollon keresztül integrálódnak a kódbázisba. A mainstream stack Neoduck típusú SaaS-hoz egyértelműen Next.js App Router + Supabase + Tailwind v4 + shadcn/ui + Vercel, mert ezen a kombináción futnak a legjobban a jelenlegi AI agentek. A következő 6 szekció lefedi, hogy mit érdemes most használni, mit nem, és miért.

*(A teljes report distilled summary-je: `wiki/global/research/2026-04-17-ai-coding-state.md`.)*
*(Az eredeti teljes szöveget a factory a Postgres-ben is archiválja a `wiki_pages` táblában — ez a file csak a belépő. A distilled summary gazdagabb, kereszthivatkozott, queryelhető.)*

A user által beküldött report tematikus szekciói:

1. **Spec-driven development** — a „vibe coding utáni" metodológia (Spec Kit, OpenSpec, Kiro, BMAD)
2. **Cloud-alapú autonóm coding agentek** — Claude Code, Codex, Cursor, Devin, Jules, Copilot, Replit, Factory
3. **GitHub trendek és open-source agent ökoszisztéma** — OpenCode, OpenHands, Cline, Goose, Aider
4. **MCP és Skills** — a két komplementer standard
5. **Cloud stack: a full-stack játszma** — Next.js, Tailwind v4, shadcn/ui, Supabase, Vercel
6. **Frontend és design** — shadcn/ui egyeduralma, v0, Lovable, Bolt
7. **Workflow és best practices** — parallel agentek, TDD, Ralph loop, AGENTS.md
8. **Lokális AI: privacy-first és zero-marginal-cost réteg** — Qwen3-Coder-Next, DeepSeek, Ollama, LiteLLM
9. **Lokális modellek, hardver, runnerek**
10. **Lokális agentic fejlesztés architektúra** — Claude Code + lokális LiteLLM, Cline + Ollama, cloud hibrid router
11. **Lokális MCP** — 52% remote halott, stdio preferált
12. **Hibrid workflow reál napi scenário**
13. **Valódi költségszámítás** — break-even elemzés
14. **Neoduck-specifikus kockázatok és red flag-ek**

Kulcs-ajánlás David gépére (RTX 5080 64GB RAM, Windows): Qwen3-Coder-Next + Claude Code Max subscription hibrid, LiteLLM router, Next.js/Supabase stack, OpenSpec workflow, parallel worktrees, TDD, szigorú quality gate-ek.

---

*Ez a fájl tudatosan rövidített marker. A distilled summary tartalmazza a kulcs-facts-eket; a konkrét decision-ök saját ADR page-ekbe kerülnek.*

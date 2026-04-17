# Changelog

All notable changes to Mandalore are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- MANDALORE backronym locked in: **M**ulti-project **A**utonomous **N**ative **D**eveloper with **A**daptive **L**LM **O**rchestration, **R**eview & **E**valuation.
- `wiki/global/concepts/ai-scrum-vision.md` — long-term directional concept doc.
- `wiki/global/concepts/three-loops.md` — architectural skeleton (outer Spec-Driven / middle Ralph / inner Karpathy).
- `wiki/global/patterns/ralph-loop.md` — bounded-iteration executor pattern (MAX_ITERATIONS=6, escalation chain).
- `wiki/global/patterns/kaizen-daily.md` — 1%/day factory-self improvement pattern, one card per day.
- `wiki/global/decisions/003-kaizen-requires-human-approval.md` — Kaizen never auto-merges.
- `wiki/global/decisions/004-quality-never-traded-for-cost.md` — Quality always wins over cost.
- `.factory/skills/ralph-loop/SKILL.md` and `.factory/skills/kaizen/SKILL.md` — executor and nightly agent prompts.
- ARCHITECTURE.md §1.5 — three-loops + Kaizen overlay diagram.
- OSS scaffolding: `LICENSE` (Apache 2.0), `NOTICE` (non-affiliation disclaimer), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`.
- `.github/` templates: bug report, feature request, issue config, PR template, CI workflow, Dependabot config.

### Changed
- Project renamed from `AutoCodeFactory` to `Mandalore`.
- Package namespace `@factory/*` → `@mandalore/*`.
- Env var prefix `FACTORY_*` → `MANDALORE_*`.
- SQLite filename `factory.sqlite` → `mandalore.sqlite`.
- Env example file `.env.factory.example` → `.env.mandalore.example`.
- Docker Compose project name and container names rebranded.
- `.gitignore` patterns updated to match new storage filenames.

### Removed
- All pre-rebrand brand tokens from source files (verified via grep; only historical reference in immutable `wiki/raw/` retained).

## [0.0.1] - 2026-04-17

- Initial scaffold: pnpm monorepo (`app`, `worker`, `shared`), Next.js 16 UI, Fastify 5 worker, Drizzle ORM + better-sqlite3, LiteLLM + Ollama local model routing, Claude Code CLI integration under the Max subscription.

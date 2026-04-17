# Contributing to Mandalore

Thanks for your interest in contributing. Mandalore is an opinionated system — the ground rules below are not about gatekeeping; they're about keeping the factory's invariants intact so that every contribution compounds instead of churns.

## TL;DR

1. Read [`README.md`](./README.md) and [`ARCHITECTURE.md`](./ARCHITECTURE.md) first.
2. Open an issue before a large PR. Small fixes (<50 LOC, one file) can go straight to PR.
3. Every PR must pass the strict gates: build, lint, typecheck, test, security_audit, simplicity_check. No exceptions (see [ADR-004](./wiki/global/decisions/004-quality-never-traded-for-cost.md)).
4. Be respectful — see [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md). Security issues: [`SECURITY.md`](./SECURITY.md).

## Ground rules (the non-negotiables)

These are architectural invariants. Violating one in a PR is a valid reason to reject it, even if the code "works":

- **No pay-per-token API keys for Claude.** All Claude integration flows through the Claude Max subscription via Claude Code CLI. See [ADR-001](./wiki/global/decisions/001-use-claude-max-subscription.md). If you need a feature that seems to require a direct Anthropic API key, open a discussion first.
- **No silent quality downgrades.** You cannot propose a change that makes a strict gate informational, skips a gate under some condition, or swaps to a cheaper model without it having to pass the same gates. See [ADR-004](./wiki/global/decisions/004-quality-never-traded-for-cost.md).
- **No auto-merged Kaizen.** Any change to the factory itself requires a human approval in the normal spec → plan → review flow. See [ADR-003](./wiki/global/decisions/003-kaizen-requires-human-approval.md).
- **Surgical changes.** Small, goal-driven diffs. See `.factory/skills/karpathy-guidelines/SKILL.md`. A PR that touches 30 files because "while I was in there" is almost always getting split.
- **Wiki hygiene.** If your change introduces a new concept, pattern, or decision, add a corresponding page under `wiki/global/`. If you retire one, update — don't delete — with a `status: deprecated` note and a pointer to the replacement.

## Development setup

See [`README.md#quick-start`](./README.md#quick-start). In short:

```bash
pnpm install
docker compose -f docker/docker-compose.yml up -d     # LiteLLM + Redis
pnpm -F worker drizzle:push                            # DB migrations
pnpm dev                                                # Next.js :3100, worker :3200
```

You'll need the Claude Code CLI installed and logged in under your Max subscription for any feature that exercises cloud escalation. For local-only dev (which covers ~70% of the code paths), you can skip the CLI and rely on the Ollama + qwen3-coder-next path.

## Branching and PRs

- Fork and branch off `main`. Branch name format: `type/short-description` (e.g. `feat/kaizen-metrics`, `fix/worktree-leak`, `docs/adr-005`).
- One concern per PR. "Refactor + feature + docs" in one PR gets split.
- PR title: conventional-commit style — `feat:`, `fix:`, `docs:`, `refactor:`, `perf:`, `test:`, `chore:`, `ci:`.
- PR description must include:
  1. **What** changed (one paragraph).
  2. **Why** (which issue/ADR/Kaizen card this addresses).
  3. **How it was tested** (gates passed + any manual verification).
  4. **Risk / blast radius** — what could break if this is wrong?
- Every PR runs the CI matrix. We do not merge with red gates. If CI fails on a flake, re-run; if it fails on substance, fix.

## What kind of contributions are welcome?

Roughly in descending order of "most likely to be merged":

1. **Bug fixes with a failing test added.** The best PRs.
2. **Small improvements to existing skills** (clearer prompts, tighter Karpathy-check wording, better gate feedback formatting).
3. **New quality gates** for languages we don't cover yet (Rust, Go, Python — see [`ARCHITECTURE.md` §6](./ARCHITECTURE.md#6-quality-gates-strict-language-agnostic)).
4. **Documentation improvements.** Especially: onboarding pitfalls, platform-specific notes (macOS/Linux we cover less than Windows+WSL2), diagrams.
5. **New ADRs** proposing invariant-level changes. These get hard review. Open a discussion first.
6. **Large new features.** Open an issue and a design doc before writing code.

Things that will likely be rejected:

- Adding pay-per-token LLM providers as a first-class option.
- Removing strict defaults on gates.
- "Simplifications" that delete ADR-enforced invariants.
- Forks/mirrors that introduce Star Wars branding or imagery (the name disclaimer in `NOTICE` is not decorative).

## Code style

- TypeScript strict, ESM, Node 20+.
- Lint/format: the project's ESLint + Prettier config — don't fight them.
- Prefer explicit types at module boundaries (routes, skill inputs/outputs, Drizzle schema).
- Error handling: typed errors at the worker API boundary (`WorkerApiError` + friends), never silently swallow.
- Logging: pino with structured fields, not freeform strings.

## Commits

- Keep commits small and logically separate.
- Commit message: conventional-commit subject, wrapped body explaining "why".
- We squash-merge PRs by default; your PR title becomes the merge commit subject, so write it like a good commit message.

## Testing

- Unit tests: vitest. Integration tests: vitest with real SQLite (never mock the DB).
- Keep test runtime under 30s per package if possible. Slow tests go behind a `SLOW=1` flag.
- If your change fixes a bug, add a regression test that fails on main and passes on your branch.

## Releasing

Releases are cut by maintainers from `main` using semver. Changelog entries go in `CHANGELOG.md` (keep-a-changelog format).

## Getting help

- Questions about architecture or direction: open a GitHub Discussion.
- Questions about a specific module: open an issue with the label `question`.
- Security issues: **do not open a public issue** — see [`SECURITY.md`](./SECURITY.md).

## Licensing

By submitting a contribution, you agree that your contribution is licensed under the terms of the [Apache License 2.0](./LICENSE) and that you have the right to submit it (standard DCO-style intent — no separate CLA for now).

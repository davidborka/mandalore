---
title: "Pattern — Kaizen daily (1%-a-day factory self-improvement)"
type: pattern
tags: [kaizen, continuous-improvement, factory-self, meta]
created: 2026-04-17
updated: 2026-04-17
sources:
  - "https://en.wikipedia.org/wiki/Kaizen"
related:
  - "concepts/three-loops"
  - "skills/kaizen"
  - "decisions/003-kaizen-requires-human-approval"
version: 1
---

# Pattern — Kaizen daily

*Kaizen* (改善) is the Japanese management principle of continuous small improvements. Mandalore operationalizes it: **one small, evidence-based, measurable improvement to the factory itself every day** — never more, never imagined.

## When

- Nightly at 23:00 local time (scheduled).
- On demand: user asks "run today's kaizen" or "what should we improve?".
- After any incident closed today: an unscheduled Kaizen runs immediately.

## Who

The [[skills/kaizen]] agent, run under the Max subscription (Sonnet is usually sufficient; Opus only if the agent's self-assessment says "complex"). Never runs inside a user project's worktree — it only touches `factory-self`.

## What the agent reads

Last 24 hours, anchored to:

1. `gateResults` — failures, timeouts, slow gates.
2. `runs` — escalations, mean iteration count, token usage per task.
3. `auditLog` — blocked tool calls, secret access anomalies, budget-exceeded events.
4. Review actions — backlog items the user bounced back.
5. `wiki_log` — orphan pages, broken wikilinks, stale pages.
6. `routines` — delegated long-horizon tasks that returned but never merged.

## What the agent produces

Exactly one artifact per day:

- **Wiki page** at `wiki/global/kaizen/{YYYY-MM-DD}.md` — a Kaizen card with *what I saw*, *what I propose*, *expected impact*, *effort*, *blast radius*, *score*, *acceptance criteria*.
- **Backlog item** in the `factory-self` project with `labels: [kaizen, {area}]`, pointing to the card.

Or, if the day was genuinely clean: a one-line note "no kaizen today" in `wiki/global/kaizen/log.md`.

## Scoring

A candidate must satisfy:
- **Evidence:** cites a specific auditLog id, runId, or gateResult id from today.
- **Size:** ≤200 LOC, ≤5 files.
- **Blast radius:** bounded — does not change ADR-level invariants.

Scored by `impact / (effort × blast_radius)`. Ties go to candidates that unblock a currently-stuck backlog item.

## Flow

```
┌──────────────────────────────────────────────────────────┐
│ 23:00  Scheduler fires Kaizen job                         │
│ 23:00  Agent reads last 24h of telemetry (above)         │
│ 23:01  Agent reads last 7 days of Kaizen cards            │
│        (avoid re-proposing)                              │
│ 23:02  Agent ranks candidates                            │
│ 23:03  Agent writes the card (or logs "no kaizen today") │
│ 23:04  Agent files the backlog item                      │
│ 23:05  Done                                               │
│                                                          │
│ Next morning                                              │
│        User reviews factory-self/inbox                   │
│        Approves → runs through normal spec → plan →      │
│        Ralph loop, merges with human approval            │
│        (see [[decisions/003-kaizen-requires-human-approval]]) │
└──────────────────────────────────────────────────────────┘
```

## Why only one card per day

- **Decision bandwidth is the bottleneck**, not agent capacity. The user reviews cards in the morning; 7 cards/day is 7 decisions and silent deprioritization.
- **Compounding matters more than bursts.** A year of singletons is 250+ merged improvements. Most "10 improvements today" days produce 1–2 merges and wasted context.
- **Bad days should skip.** "No kaizen today" is a valid outcome and a marker that the factory was healthy.

## Anti-patterns

- **Re-proposing a rejected change.** The agent scans 7 days of history first; if today is different, say *why*, else skip.
- **Speculative improvements.** "We might need X someday" is not a Kaizen. Karpathy-rule violated.
- **Grand rewrites disguised as Kaizen.** If it's >200 LOC or >5 files, it's a regular backlog item, not a Kaizen.
- **Changing invariants.** ADR-001 (subscription only), human-approval-for-merge, Kaizen-approval rule — these require a human-written spec, not a Kaizen.

## Metrics to watch

A healthy Kaizen stream, reviewed weekly in the Wiki Lint + Audit Report:

- **Cards/week:** 5–7 (if 0, either the system is already great or the Kaizen agent is broken; investigate).
- **Approval rate:** 60–85% (too high = cards are trivial; too low = cards are speculative).
- **Time-from-card-to-merge:** <48h (if older, cards are stale; raise or close).
- **Impact realized:** measured on the next 7 days' telemetry vs. the card's `expected impact`.

## References

- [[skills/kaizen]] — the agent prompt.
- [[concepts/three-loops]] — why Kaizen sits above the three runtime loops.
- [[decisions/003-kaizen-requires-human-approval]] — the non-negotiable gate.

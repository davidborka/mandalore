---
title: "ADR-003 — Kaizen proposals require human approval before merge"
type: decision
tags: [adr, kaizen, safety, self-improvement]
created: 2026-04-17
updated: 2026-04-17
version: 1
status: accepted
related:
  - "patterns/kaizen-daily"
  - "decisions/001-use-claude-max-subscription"
  - "skills/kaizen"
---

# ADR-003 — Kaizen proposals require human approval before merge

## Status
Accepted — 2026-04-17.

## Context
Mandalore includes a [[patterns/kaizen-daily]] pattern: a nightly agent reads the factory's own operational telemetry and proposes one small improvement per day to the factory itself. The obvious optimization is to let that agent self-merge when its proposed change is small, well-scoped, and gates green — "if the agent can change user projects autonomously under gates, why not change itself?"

## Decision
**Kaizen-proposed changes always require human approval.** The Kaizen agent:

- Writes a Kaizen card to `wiki/global/kaizen/{date}.md`.
- Files a backlog item in the `factory-self` project with status `inbox`.
- Does NOT advance past `inbox` on its own. The user approves, the normal spec → plan → execute flow runs, and the PR is human-merged.

Even when the Kaizen agent's own scoring says `impact: 5, effort: 1, blast: 1`, the change sits in inbox until the user signs off.

## Rationale

1. **A self-modifying autonomous system must be observable.** If Kaizen auto-merged, the factory's behavior today would differ from yesterday without any human noticing. Observability demands that every change pass under a human's eye once.
2. **Positive feedback loops are dangerous.** The Kaizen agent reads the factory's telemetry. If it could modify the telemetry producers (prompt wordings, gate thresholds) without oversight, it could systematically bias *its own future inputs*. The agent can propose the change; it cannot also be the judge of it.
3. **Safety invariants need human defense.** ADR-001 (subscription-only), 6-layer security defense, audit log integrity — these are exactly the things a well-intentioned Kaizen might try to "streamline." A human reading the diff is the last defense.
4. **Decision bandwidth is the point.** The Kaizen pattern is calibrated at one card per day precisely because human review is the bottleneck and we want it to be. Removing the human makes the bottleneck disappear and the volume explode, which defeats the "1%" framing.

## Consequences

Positive:
- The factory's configuration at time T is always fully explained by a sequence of human-reviewed changes. There is no "the agent tuned itself overnight" class of incident.
- The Kaizen stream is legible — a weekly audit reads a list of human-approved improvements, not a black-box diff history.
- Trust in the factory grows with each approved Kaizen; the user builds intuition for where the agent's judgment is good vs. shaky.

Negative:
- Latency: a Kaizen card proposed Monday night isn't merged until Tuesday at the earliest.
- Operator overhead: the user must triage daily. Mitigated by the 1-card-per-day cap and by Kaizen cards being short, evidence-anchored, and small-scoped by construction.

## Exceptions
None. There are no auto-merged Kaizens, period. If we ever want to introduce "trivial prompt-typo fixes auto-merge", that itself needs a human-written ADR amending this one.

## Alternatives considered

**A. Auto-merge if Kaizen score ≥ 4 AND gates green.** Rejected: see rationale #2 — the agent scoring itself is exactly the self-referential loop we want to break.

**B. Auto-merge after 7 consecutive days of user approvals on similar cards.** Rejected: pattern-matching on "similar" invites drift. Each card is a distinct change.

**C. Auto-merge in a shadow mode that the user can inspect retroactively.** Rejected: retroactive review is not review; it's a post-hoc explanation. The user must catch the bad change before it ships.

## References
- [[patterns/kaizen-daily]]
- [[skills/kaizen]]
- [[decisions/001-use-claude-max-subscription]] — the other non-negotiable invariant.

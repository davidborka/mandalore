---
title: "ADR-004 — Quality is never traded for cost"
type: decision
tags: [adr, principles, quality, cost, invariant]
created: 2026-04-17
updated: 2026-04-17
version: 1
status: accepted
related:
  - "decisions/001-use-claude-max-subscription"
  - "concepts/ai-scrum-vision"
  - "patterns/ralph-loop"
  - "skills/karpathy-guidelines"
---

# ADR-004 — Quality is never traded for cost

## Status
Accepted — 2026-04-17.

## Context
Mandalore is explicitly a cost-conscious system. ADR-001 fixes Claude transport to the Max subscription (flat rate, not pay-per-token). Routing prefers local Ollama models (70/30 local/cloud target). The escalation chain exists precisely to keep cheap paths hot. **These are cost decisions.**

The question this ADR answers: *when those cost decisions conflict with code quality, which wins?*

## Decision
**Quality always wins.** No cost optimization may degrade:

1. Strict quality gates (build, lint, typecheck, test, security_audit, simplicity_check).
2. Acceptance criteria coverage (every criterion mapped to a passing gate or test).
3. Security invariants (6-layer defense, never-list, audit log completeness).
4. Human review requirements (spec approval, plan approval, merge approval, Kaizen approval per ADR-003).
5. Correctness of produced artifacts (a cheaper model that produces wrong code is more expensive than the expensive model that produces correct code).

The routing system prefers local models **when they succeed at the same quality bar**. When they fail a gate, the Ralph loop escalates to Sonnet, then Opus, then Claude Routines — even though each step costs more. Escalation is a feature, not a failure mode.

## Rationale

1. **Bad code written by a cheap model is a liability on the balance sheet, not an asset.** Every LOC of wrong code generates tech debt, incident risk, or rework cost. Factor those in and the cheapest-per-token model is often the most expensive per-outcome.
2. **Cost savings compound; so does rot.** A factory that merges 100 mediocre PRs to save tokens has created 100 mediocre PRs to maintain. The local-first router is an optimization over the quality frontier, not a constraint on it.
3. **Trust is the scarce resource, not tokens.** Long-horizon autonomy (6h+ runs) depends on the human trusting the factory's output enough to approve merges quickly. Quality-degrading cost savings destroy that trust faster than any token budget recovers from it.
4. **ADR-001 already bounds cost.** The Max subscription is a flat rate; cost is bounded regardless of how much Sonnet/Opus the Ralph loop invokes. Local-first is a throughput + latency choice inside a bounded cost envelope, not a cost-savings rule that can be weakened.

## Consequences

Positive:
- Gates are strict by default. Making a gate non-strict requires a spec-level acceptance criterion saying so.
- Escalation is encouraged, not apologized for. A task that escalates to Opus is a task the factory got right — the alternative is a failed merge.
- The cost dashboard measures tokens and subscription-quota usage, not "savings from avoided escalations." We don't reward shirking.

Negative:
- Some tasks cost more than they would with a "good enough" local model. Accepted.
- Throughput on heavily-escalated days is lower than on clean days. Accepted.

## Operational rules (to prevent drift)

- **Never add a `strict: false` gate without a linked spec acceptance criterion** explaining why the gate is informational for this task.
- **Never add a "cost threshold" that silently downgrades a model or skips a gate.** The Orchestrator may *pause* when the per-run budget is reached (and ask the user), but it may not *downgrade quality* to stay under budget.
- **Never train the Kaizen agent to prefer "cheaper" over "better".** Kaizen scoring uses `impact / (effort × blast_radius)`; cost does not appear in the scoring function.
- **Model selection is by capability, not price.** The router's escalation chain is ordered by capability; price is an ADR-001 consequence, not a router input.

## Alternatives considered

**A. "Adaptive quality mode": relax gates when budget is tight.** Rejected: the "tight budget" state becomes permanent the moment it's reachable; quality degrades silently.

**B. "Cheap-mode for experimental projects".** Rejected: the factory has no notion of "experimental" vs. "production" projects — every repo has real users or becomes one. Quality must not depend on a mode flag.

**C. "Time budget instead of quality budget."** Rejected: time bounds are for scheduling (how long before we ask the user), not for quality. A long-running task is fine; a failing-gate task is not.

## References
- [[decisions/001-use-claude-max-subscription]] — the cost envelope that makes this ADR cheap to honor.
- [[concepts/ai-scrum-vision]] — the long-term direction this invariant protects.
- [[patterns/ralph-loop]] — escalation mechanism.
- [[skills/karpathy-guidelines]] — surgical small changes keep quality and cost both low.

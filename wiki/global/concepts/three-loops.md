---
title: "Three loops — how Spec-Driven, Ralph, and Karpathy compose in Mandalore"
type: concept
tags: [architecture, loops, spec-driven, ralph-loop, karpathy]
created: 2026-04-17
updated: 2026-04-17
sources:
  - "wiki/raw/research/2026-04-17-ai-coding-state-report.md"
related:
  - "patterns/ralph-loop"
  - "patterns/kaizen-daily"
  - "skills/karpathy-guidelines"
  - "skills/spec-writer"
  - "skills/plan-writer"
version: 1
---

# Three loops

Mandalore's autonomy comes from three nested loops, each operating at a different time scale. Treating them as one loop ("the AI just codes") produces drift and runaway cost. Treating them as three composable loops with explicit boundaries is what makes 6-hour autonomous runs possible.

## The outer loop — Spec-Driven Development

Scale: per-backlog-item, minutes to hours of human attention.

Every backlog item goes through the gated flow before any code is written:

```
inbox → specifying → spec_review → planning → plan_review → queued → running → review → done
```

- The [[skills/spec-writer]] produces a spec (what + why), never how.
- The human approves the spec.
- The [[skills/plan-writer]] produces a plan — a DAG of surgical tasks with explicit `touches_files` and `complexity_hint`.
- The human approves the plan.
- The Orchestrator schedules the plan's tasks onto parallel worktrees.

The outer loop's job is to refuse to start implementation on an ambiguous ask. If the spec doesn't have a testable acceptance criterion, the outer loop doesn't schedule work.

## The middle loop — the Ralph loop (per task)

Scale: per-task, many tight iterations per hour.

See [[patterns/ralph-loop]]. For each task, the Executor runs:

```
read state → karpathy self-check → propose smallest diff → apply → run gates → decide
```

Bounded by `MAX_ITERATIONS` (default 6) and `budget.per_backlog_tokens`. On stuck gates, escalates `qwen3-coder → sonnet → opus → Claude Routine`. Terminates on **all strict gates green**, not on agent opinion.

The middle loop's job is to make *progress per iteration measurable*. Every iteration either closes a failing gate or explains in auditLog why it didn't. No "I'm working on it" — either the gate moved, or we learned something, or we escalate.

## The inner check — Karpathy self-check (per iteration)

Scale: one iteration — a single question "should I even do this?"

See [[skills/karpathy-guidelines]]. Before every Ralph iteration:

1. **Think Before Coding** — state the intended change in ≤3 lines.
2. **Simplicity First** — is this under 50 LOC? Does it advance a failing criterion?
3. **Surgical Changes** — am I touching only files in `touches_files`?
4. **Goal-Driven Execution** — which acceptance criterion does this iteration target?

If any answer is "no" or "don't know" → **pause the loop, write a note, do not guess**. The Karpathy check is the thing that prevents the middle loop from generating 2000 LOC of plausible-looking code that doesn't actually move a gate.

## How they compose

```
┌─ Outer loop: Spec-Driven (human-in-the-loop)  ────────────────────┐
│                                                                    │
│   backlog → spec (approved) → plan (approved)                     │
│                                                                    │
│   ┌─ Middle loop: Ralph (bounded auto-iteration) ────────────┐    │
│   │                                                            │    │
│   │   ┌─ Inner check: Karpathy (per-iteration self-audit) ─┐ │    │
│   │   │                                                      │ │    │
│   │   │  think → simplify → be surgical → be goal-driven     │ │    │
│   │   │                                                      │ │    │
│   │   └──────────────────────────────────────────────────────┘ │    │
│   │                                                            │    │
│   │   gate run → decide → next iteration OR done OR escalate   │    │
│   │                                                            │    │
│   └────────────────────────────────────────────────────────────┘    │
│                                                                    │
│   review → merge → PostMerge Wiki Writer → done                   │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘

   ┌─ Daily overlay: Kaizen (1% / day, factory-self) ────────────┐
   │                                                               │
   │   End-of-day agent reads the outer+middle+inner loop         │
   │   telemetry and proposes ONE small improvement to the        │
   │   factory itself. See [[patterns/kaizen-daily]].             │
   │                                                               │
   └───────────────────────────────────────────────────────────────┘
```

## Why this works

1. **Each loop has a different exit condition.** The outer loop exits on human approval. The middle loop exits on gate green. The inner check exits on "yes, smallest possible change". Mixing these creates the classic "AI that never knows when to stop" failure mode.
2. **Each loop has its own clock.** Outer runs at human speed (minutes). Middle runs at iteration speed (seconds to a minute per iteration). Inner runs at thought speed (a few tokens).
3. **Escalation only happens at the middle boundary.** Local model → Sonnet → Opus → Routine. The outer loop never escalates — a hard spec is a spec problem, not a model problem.
4. **Kaizen operates across all three** by reading the *telemetry each loop emits*, not the source code. This makes the factory observable to itself.

## References

- [[patterns/ralph-loop]] — the Ralph Wiggum inspiration and implementation.
- [[patterns/kaizen-daily]] — the daily improvement pattern.
- [[skills/karpathy-guidelines]] — the inner self-check rules.
- [[skills/spec-writer]] · [[skills/plan-writer]] — the outer loop agents.
- [[decisions/001-use-claude-max-subscription]] — why the middle loop's escalations are cost-bounded.

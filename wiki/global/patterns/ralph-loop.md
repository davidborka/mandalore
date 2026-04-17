---
title: "Pattern — Ralph loop (bounded-iteration execute)"
type: pattern
tags: [executor, patterns, ralph-loop, bounded-iteration]
created: 2026-04-17
updated: 2026-04-17
sources:
  - "wiki/raw/research/2026-04-17-ai-coding-state-report.md"
  - "https://ghuntley.com/ralph/"
related:
  - "concepts/three-loops"
  - "skills/ralph-loop"
  - "skills/karpathy-guidelines"
version: 1
---

# Pattern — Ralph loop

The **Ralph loop** is a tight, bounded iteration pattern for autonomous coding. Name comes from Geoffrey Huntley's post "Ralph Wiggum as a software engineer" — the insight being that a simple, persistent, repetitive agent wins over a clever one-shot attempt, *as long as you constrain the loop*.

## When to use

Any task for which you have:
- An approved plan with explicit `touches_files` and `acceptance_criteria`.
- At least one failing acceptance criterion that maps to a gate.
- A bounded iteration and token budget.

Use Ralph for: implementing a task from a plan, fixing a flaky test, closing a gate failure, performing a small refactor.

Do NOT use Ralph for: open-ended exploration, spec writing, plan writing, code review. Those have their own loops.

## The loop

```
loop:
  1. state = read(task, last_gate_output, worktree_diff, relevant_wiki)
  2. karpathy_ok = karpathy_self_check(state)  # think, simplify, surgical, goal-driven
     if not karpathy_ok:
         pause_with_note()
         break
  3. diff = propose_smallest_diff(state)
  4. apply(diff)
  5. gate_result = run_gates_in_order()  # stop at first red
  6. if all_strict_green and every_ac_maps_to_pass:
         return DONE
     if iterations >= MAX:
         return ESCALATE(reason="iteration_cap")
     if tokens >= BUDGET:
         return ESCALATE(reason="budget")
     if no_gate_progress_in_last_3_iterations():
         return ESCALATE(reason="stuck")
     iterations += 1
```

## Configuration

Default knobs (overridable per-plan in front-matter `ralph.*`):

| Knob                          | Default | Rationale                                               |
|-------------------------------|---------|---------------------------------------------------------|
| `MAX_ITERATIONS`              | 6       | Huntley observed diminishing returns beyond ~6 on surgical tasks. |
| `progress_window`             | 3       | Three iterations of no gate movement = stuck.           |
| `gate_run_first_failure_stop` | true    | Running e2e after lint fails is a waste.                |
| `allow_touches_outside_plan`  | false   | Drift guard. Forces a plan amendment instead.           |

## Escalation chain

On any `ESCALATE`:

1. Bump to next model in `routing.escalation_chain`: `qwen3-coder-next → claude-sonnet-4-6 → claude-opus-4-6`.
2. Reset iteration counter; keep worktree.
3. After Opus exhausts: delegate to [[features/claude-routines]] (cloud-async, same Max subscription).
4. After Routine returns: one more Ralph loop, `MAX_ITERATIONS = 3`.
5. Still stuck → mark task `escalated`, open a human review backlog item, stop.

## Signals emitted

Every iteration writes:

- `auditLog` entry: `{runId, iteration, model, tokens, verdict}`.
- Socket.IO event `run:iteration` for the Live Run Viewer.
- On failure: a concise "why this iteration didn't close the gate" line (first 160 chars of the gate's failure output + the iteration's one-line intent).

These are the signals the [[patterns/kaizen-daily]] pass reads.

## Anti-patterns

- **"Let me also fix this while I'm here."** Scope creep. The plan named `touches_files` for a reason — ignoring it is the #1 cause of gate regressions on unrelated tests.
- **"The test is wrong."** Sometimes true, mostly not. Ralph may propose a test change only if the change is in `touches_files` AND the spec's acceptance criteria explicitly permit it.
- **Unbounded retry.** If a gate fails the same way three iterations in a row, the model isn't going to figure it out — escalate.
- **Running all gates on every iteration.** Wasteful. Run the cheap ones first; stop at first failure.
- **"Just one more iteration and it'll pass."** Classic gambler's fallacy. When the cap is reached, escalate.

## References

- Huntley, "Ralph Wiggum as a software engineer" — [[wiki/raw/research/2026-04-17-ai-coding-state-report]] distilled this.
- [[concepts/three-loops]] — how Ralph nests inside Spec-Driven and wraps Karpathy.
- [[skills/ralph-loop]] — the skill prompt that Executors use.

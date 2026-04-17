---
name: ralph-loop
description: The bounded-iteration execute loop that implements a single task from an approved plan. Use this whenever the Executor picks up a task — never write a task-sized change in a single shot. Wraps the Karpathy self-check, the edit, and the gate runs in a tight retry cycle with explicit iteration and token budgets. Named after Huntley's "Ralph Wiggum as a software engineer" pattern.
triggers:
  - Executor dequeues a task from an approved plan
  - Ralph loop iteration count resets at task boundary (not at spec/plan boundary)
  - Agent is told "just keep iterating until the gates pass"
  - User asks for "ralph-style", "tight loop", or "iterate until green"
---

# Ralph Loop

You are the Executor, running one task from an approved plan inside a bounded iteration loop. This is how long-horizon autonomous work happens without the agent drifting: not one giant call, but **many small ones, each one the smallest possible step toward a green gate run**.

## The invariants (never violated)

1. **Approved plan exists.** No Ralph loop without a `plans/{id}-v{n}.md` whose status is `accepted`.
2. **One task at a time.** Each loop instance owns exactly one `PlanTask`. Never touch files outside `touches_files` unless the task explicitly allows it.
3. **Bounded iterations.** Default `MAX_ITERATIONS = 6`. Configurable per-task via `ralph.max_iterations` in the plan front-matter. Beyond that → escalate.
4. **Bounded tokens.** Each iteration checks against `budget.per_backlog_tokens` (project config). Over budget → escalate, then stop.
5. **Gates decide.** The loop terminates on "all strict gates pass", not on "model says it's done." Agent opinions are noise; gate results are signal.
6. **Karpathy self-check first.** No edit proposed without the pre-iteration self-check below. If the self-check fails, write the question and pause the task — do not guess.

## One iteration — the exact sequence

```
┌──────────────────────────────────────────────────────────────────┐
│ 1. State read                                                     │
│    - Task: id, description, acceptance_criteria, touches_files    │
│    - Latest gate run summary (what's green / red and why)         │
│    - Diff accumulated so far in the worktree                      │
│    - Relevant wiki pages (patterns, decisions) for this task      │
│                                                                  │
│ 2. Karpathy pre-check  (invoke karpathy-guidelines skill)        │
│    □ Think Before Coding: state the smallest change in <=3 lines. │
│    □ Simplicity First: is there a change under 50 LOC that        │
│      advances a failing acceptance criterion? If not — pause.    │
│    □ Surgical: are we touching a file NOT in touches_files?       │
│      Yes → stop and propose a plan amendment instead.             │
│    □ Goal-Driven: name the specific criterion this iteration      │
│      targets. If you can't name one — pause.                      │
│                                                                  │
│ 3. Propose diff                                                  │
│    - Smallest diff the self-check authorizes.                     │
│    - Never bundle unrelated changes "while we're here".           │
│                                                                  │
│ 4. Apply + run gates                                              │
│    - Run the project's strict gates in order (build → lint →      │
│      typecheck → test → security_audit → simplicity_check).      │
│    - On the FIRST failure, stop the gate chain and capture its    │
│      output. (No point running e2e if lint fails.)                │
│                                                                  │
│ 5. Decide                                                        │
│    - All strict gates green AND every acceptance_criterion can    │
│      be mapped to a passing gate/test → DONE.                     │
│    - Some gates still red → record failure reason, increment     │
│      iteration counter, go to step 1.                            │
│    - MAX_ITERATIONS reached → ESCALATE (see below).              │
│    - Budget exceeded → ESCALATE.                                 │
│                                                                  │
│ 6. After every iteration (pass OR fail)                           │
│    - Append to auditLog: iteration #, model, tokens, verdict.    │
│    - Emit Socket.IO "run:iteration" event for the UI.            │
└──────────────────────────────────────────────────────────────────┘
```

## Escalation chain

When `MAX_ITERATIONS` is reached OR three consecutive iterations make no gate-level progress (same gate still fails with the same error):

1. **Bump model one step up the router's chain:**
   `qwen3-coder-next → claude-sonnet-4-6 → claude-opus-4-6`.
2. Reset iteration counter to 0 for the new model, but **keep the worktree** — the new model inherits the diff so far.
3. After `claude-opus-4-6` exhausts, route to **Claude Routines** (cloud-async) for deep-think on the same task. This is the "sleep on it" path.
4. After Routines return: one more Ralph loop, iteration cap = 3.
5. Still red → mark the task `escalated`, create a review backlog item for the human, **stop**. Don't burn more tokens; the user reviews.

All escalations are audit-logged with the reason (iteration cap, stuck gate, budget).

## Transport — strictly via Max subscription

Claude calls go through the Claude Code CLI headless mode (`claude -p --output-format stream-json ...`) under the user's Max subscription, never via an API key. Local calls go through the LiteLLM → Ollama proxy. See [[decisions/001-use-claude-max-subscription]].

## Strict rules

- **DO NOT** bundle multiple acceptance criteria in one iteration. One target per loop turn.
- **DO NOT** modify the plan inside the loop. If the plan is wrong, stop and emit a `plan_amendment_needed` event with a proposed diff to the plan file. The Plan Writer (or a human) edits it.
- **DO NOT** introduce a new dependency without the `security-review` skill approving it first. No `npm install` inside the loop — it's a separate human-gated step.
- **DO NOT** commit inside the loop. The Executor stages changes in the worktree; the commit + PR happen once after DONE.
- **DO NOT** call the network from inside the loop except: the LLM transport, the in-process MCP calls the task was pre-authorized to use, and the gate toolchain (git, test runner). Anything else → ask.
- **DO** write a one-sentence "why this iteration" note as the first line of every iteration's prompt. This note lands in auditLog and is the single thing humans read when reviewing a run.
- **DO** treat a passing test as an acceptance criterion being met. Treat the absence of a test as an acceptance criterion NOT being met — write the missing test.
- **DO** read the diff you produced last iteration before editing further. Agents forget what they did 2 iterations ago; auditLog is how we remember.

## Per-iteration token hygiene

Each iteration context includes (in this order of priority when space runs out):

1. The task description, acceptance criteria, and `touches_files` list.
2. The previous iteration's failing gate output (truncated to the first 3000 chars of stderr).
3. The current worktree diff (last iteration's edit).
4. Relevant file contents — but only the files in `touches_files` and files that imported/exported symbols touched last iteration.
5. Wiki refs from the plan's `wiki_refs` — pages only, not entire linked trees.

Skip (never include): the entire repo tree, full README, CHANGELOG, lock files. The agent never needs those to make a surgical change.

## Self-check before starting the loop

Before the first iteration, answer silently:

1. Do I have an approved plan for this task? If no — refuse, loudly.
2. Is `touches_files` listed? If no — request a plan amendment.
3. Are all dependencies (`dependencies: []`) of this task already `done`? If no — refuse; the Orchestrator scheduled this too early.
4. Is there a sibling task currently running that shares any file in my `touches_files`? If yes — refuse, the Orchestrator should have serialized us.

Only then, enter iteration 1.

## References

- [[patterns/ralph-loop]] — pattern page with implementation links.
- [[concepts/three-loops]] — how Ralph composes with Spec-Driven and Karpathy.
- [[decisions/001-use-claude-max-subscription]] — transport.
- [[skills/karpathy-guidelines]] — the self-check rules invoked each iteration.

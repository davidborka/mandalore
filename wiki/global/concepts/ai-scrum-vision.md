---
title: "AI Scrum — the long-term direction Mandalore is aimed at"
type: concept
tags: [vision, ai-scrum, agile, autonomy, long-horizon]
created: 2026-04-17
updated: 2026-04-17
version: 1
status: directional
related:
  - "concepts/three-loops"
  - "patterns/kaizen-daily"
  - "patterns/ralph-loop"
  - "decisions/001-use-claude-max-subscription"
  - "decisions/004-quality-never-traded-for-cost"
---

# AI Scrum — the long-term direction

Mandalore's near-term job is to ship one repo, reliably, with a small number of parallel worktrees and a human in the approval loop. The long-term direction is bigger: **AI Scrum** — a team-scale agentic development system where the human plays the role of product owner + tech lead, and the agents play every other role on a scrum team, on a sprint cadence, using best practices, and with cost discipline that is never allowed to touch the quality bar.

This page is directional, not prescriptive. It describes *where* Mandalore is going so that every smaller decision (a gate threshold, a routing knob, a Kaizen card) can be judged against the same north star. Nothing on this page is a committed feature — features are committed via specs + ADRs, not vision docs.

## What we mean by "AI Scrum"

A real scrum team has a set of well-known roles and ceremonies. AI Scrum maps each to an agent or loop, keeping the human firmly in the product-owner seat:

| Scrum role / ceremony | AI Scrum analogue in Mandalore |
|---|---|
| Product Owner | **The human.** Writes intent, approves specs, approves merges. Never auto-delegated. |
| Tech Lead / Architect | **The human**, supported by [[skills/spec-writer]] and [[skills/plan-writer]] which draft artifacts the human approves. |
| Scrum Master | **Orchestrator** — the component that enforces flow (WIP limits, gate cadence, escalation rules, worktree lifecycle). |
| Developer(s) | Parallel **Executors** running the [[patterns/ralph-loop]] in isolated git worktrees. |
| Reviewer | **Reviewer agent** — reads diff + gate outputs, produces a review the human signs off on. |
| QA / Test engineer | The **strict quality gates** (build, lint, typecheck, test, security_audit, simplicity_check). Plus escalations that *generate* missing tests when acceptance criteria demand them. |
| Retrospective | **Daily Kaizen** ([[patterns/kaizen-daily]]) — the factory's self-inspecting ritual. One small, evidence-backed improvement per day. |
| Sprint planning | The **outer loop** — spec review → plan review → backlog prioritization, on whatever cadence the human runs it (daily, weekly). |
| Daily stand-up | **Live Run Viewer** + the end-of-day Kaizen card. The human's "morning routine" is reading last night's run tape, not interrogating teammates. |
| Backlog grooming | The **inbox triage** — human + spec-writer shape raw ideas into specs. Speculative items die here, not after implementation. |
| Definition of Done | **Every acceptance criterion maps to a passing strict gate.** No softer definition is ever accepted ([[decisions/004-quality-never-traded-for-cost]]). |

This is not a reskinned scrum board. The point is that the *discipline* of scrum — explicit roles, short feedback loops, retrospectives, a shared definition of done, visible WIP — composes cleanly with an agentic system, *and* the agents can carry the toil (context gathering, gate running, diff writing) that normally eats a human team's week.

## Why scrum as the target, not "autonomous agent doing everything"

1. **Humans stay accountable for intent.** Scrum's product-owner role is precisely the thing you must not delegate to an agent: "what should we build and why". The factory's job is to maximize throughput on *approved* intent, never to generate its own.
2. **Ceremonies map to natural checkpoints where humans can intervene cheaply.** Sprint planning, review, retro — each is a place where a human pokes the system with low marginal cost. AI Scrum preserves these as *intentional* human touchpoints, not as friction to be eliminated.
3. **Retros are where a 1%/day system compounds.** Without a retro, "continuous improvement" becomes "random wandering". [[patterns/kaizen-daily]] is the mechanism; AI Scrum is the frame that makes the Kaizen feed *actionable* because there's a shared model of how the team operates.
4. **Scrum has a language for WIP limits.** A scrum team that tries to parallelize 40 stories ships 0. The Orchestrator caps parallel worktrees at ≤3 for exactly the same reason. AI Scrum makes this limit a first-class, visible property of the system, not a buried config value.

## Design invariants for the AI Scrum direction

These are the invariants the long-term design is aimed at. Any ADR or spec that proposes to violate one should be rejected until the invariant itself is debated.

1. **Local-first, escalate-on-capability — never on panic.**
   The router prefers local Ollama models (Qwen3-Coder-Next and friends on the RTX 5080). It escalates to Sonnet → Opus → Claude Routines **only because a gate failed, a budget was exhausted, or the model self-reports stuck**. Escalation is a signal, not a shame. See [[patterns/ralph-loop]].

2. **Subscription-bounded cost.**
   All cloud LLM usage flows through the Claude Max subscription ([[decisions/001-use-claude-max-subscription]]). No pay-per-token API keys, ever. Cost is therefore a flat-rate + local-compute envelope, not a per-task lever.

3. **Quality is never the variable that moves.**
   [[decisions/004-quality-never-traded-for-cost]]. If cost pressure rises, we pause and ask the human; we do not silently downgrade a model or skip a gate.

4. **Every acceptance criterion is testable.**
   If a story has an AC the factory can't map to a passing gate or a passing test, the story bounces back to specifying. No AC ever becomes "verified by vibes".

5. **Human approval at the three named points.**
   Spec approval, plan approval, merge approval. Kaizen cards add a fourth ([[decisions/003-kaizen-requires-human-approval]]). These four are the price of autonomy and they are not negotiable.

6. **Observability is not optional.**
   Every Ralph iteration writes an auditLog entry. Every gate run persists its output. Every Kaizen card cites its evidence. A factory you can't read is a factory you can't trust; a factory you can't trust is not autonomous, it's just gambling.

7. **The factory improves itself, one card at a time.**
   The Kaizen pattern ([[patterns/kaizen-daily]]) is how "continuous improvement" stops being a slogan and becomes a merge-tracked stream of diffs. 250+ merged improvements per year, not 1 grand rewrite.

## What's in the MVP vs. what's in the vision

| Capability | MVP (now) | AI Scrum (later) |
|---|---|---|
| Parallel executors | ≤3 worktrees, one repo | ≤3 worktrees × N repos, orchestrated like a scrum board |
| Ceremonies | End-of-day Kaizen only | Daily Kaizen + weekly Wiki Lint + per-sprint retro synthesizing both |
| Review | Human reads diff + gate output | Reviewer agent pre-digests the diff; human approves or dives deeper |
| Spec + plan | One-shot agent drafts | Interactive refinement with the human over multiple passes, versioned |
| Stories | Backlog items with spec + plan | Epic → story → task DAG with proper rollups |
| Estimation | `complexity_hint` (simple/moderate/complex) | Calibrated estimate using historical gate-pass rates by complexity bucket |
| Metrics | Gate outcomes, token usage | Velocity-per-repo, Kaizen-approval rate, escalation-rate, trust index |
| Multi-user | Single user, single machine | Multiple humans as product owners on different repos, same factory |

The MVP is not AI Scrum. The MVP is **the smallest honest step** toward AI Scrum that already respects every design invariant above. That's the only way the long-term vision is reachable — by never shipping anything that violates its invariants, even in week one.

## What this direction is NOT

- **Not a "replace the developer" story.** The product-owner + tech-lead role stays human. AI Scrum moves the human up the stack, it doesn't remove them.
- **Not a pitch for zero-touch autonomy.** Long-horizon runs (6h+) are the tool, not the goal. The goal is high-quality merges per day of the human's attention, not high ratio of autonomous minutes to total minutes.
- **Not an "AI writes the whole company" fantasy.** Only code tasks that pass strict gates ship. The factory has no opinion on marketing, customer support, or financial operations, and does not take financial actions on the user's behalf.
- **Not cost-minimized.** It's capability-optimized inside a bounded-cost envelope ([[decisions/001-use-claude-max-subscription]] + [[decisions/004-quality-never-traded-for-cost]]).

## References

- [[concepts/three-loops]] — the architectural skeleton AI Scrum runs on.
- [[patterns/ralph-loop]] — the middle-loop executor pattern.
- [[patterns/kaizen-daily]] — the retro / continuous-improvement ritual.
- [[decisions/001-use-claude-max-subscription]] — cost envelope.
- [[decisions/003-kaizen-requires-human-approval]] — human accountability for factory self-changes.
- [[decisions/004-quality-never-traded-for-cost]] — the prime directive.

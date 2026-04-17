---
title: Karpathy Guidelines (skill)
type: skill
tags: [skill, coding-behavior, anti-overengineering, quality]
created: 2026-04-17
updated: 2026-04-17
sources:
  - raw/skills/andrej-karpathy-skills.md
related:
  - [[claude-agent-sdk]]
  - [[spec-writer]]
  - [[plan-writer]]
version: 1
---

# Karpathy Guidelines

## Summary

Behavioral guidelines skill, amely az LLM-coding gyakori hibáit csökkenti: nem megkérdezett assumption-ök, overcomplication, nem-surgical változtatások, hiányzó success criteria. Karpathy 2026 februári megfigyeléseiből származik, négy elvre épül.

## Négy alapelv

1. **Think Before Coding** — Don't assume, don't hide confusion, surface tradeoffs. Stop and ask when confused.
2. **Simplicity First** — Minimum kód, ami megoldja a problémát. Nothing speculative. No features beyond what was asked. If 200 lines could be 50, rewrite it.
3. **Surgical Changes** — Touch only what you must. Ne "improvőld" az adjacent kódot. Minden módosított sor trace-elhető a userkérésre.
4. **Goal-Driven Execution** — Define success criteria. Loop until verified. Teszt-first nontrivial taskokra.

## Mit csökkent

| Hiba | Mit tesz ellene |
|------|-----------------|
| Silent wrong assumptions | Kényszeríti az explicit state-elést |
| Overengineering, bloated abstractions | Simplicity-first szabály, senior-engineer-test |
| Unrelated "improvements" | Surgical changes szabály, trace-to-request |
| "Úgy tűnik működik" attitűd | Verifiable success criteria kötelező |

## Hogy használjuk a factoryban

1. **Minden execute-agent** prompt elején directive: `Follow @.claude/skills/karpathy-guidelines/SKILL.md at all times.`
2. **Spec agent** follow-up lépés: `Does this task obviously over-scope? If yes, narrow it.`
3. **Plan agent** task decomposition elv: `<200 LOC per task; if over, split.`
4. **Quality Gate post-check** (Opus simplicity-checker): PR diff > 400 LOC ÉS egy task → auto-flag over-engineering gyanúra, human review.
5. **Review stage**: "Every changed line maps to the spec? If not, what's extra?" checklist.

## Observed payoffs (will be tracked)

*(empty — factory deployment után adatot gyűjtünk; fill in after 2 weeks of usage)*

## Sources

- GitHub: `github.com/forrestchang/andrej-karpathy-skills` — skill repo (MIT)
- Original: Karpathy X post, 2026-02 (linked in skill SKILL.md)
- Copied into: `.factory/skills/karpathy-guidelines/SKILL.md`

## See also

- [[spec-writer]] skill — kiegészítő
- [[plan-writer]] skill — ezen elvek alapján bontja fel a plant
- [[2026-04-17-ai-coding-state]] — a user által beküldött report explicit említi ezeket az elveket mainstream-té válóként

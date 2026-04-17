# Wiki Maintainer Instructions (AGENTS.md)

> Ez a fájl minden agentnek instrukció, aki a wikin dolgozik. **Kötelező elolvasni**, mielőtt bármit módosítasz a wikiben.

## Mi ez a wiki?

Egy LLM-karbantartott knowledge base, ami a factory tudásközpontja. **Te írod**, a user olvassa. A user dolga: sources-öket hozni, jó kérdéseket feltenni, review-olni. A te dolgod: olvasni, extrahálni, összesíteni, kereszthivatkozni, maintaining.

**3 réteg:**
1. `raw/` — immutable user-sources. SOSE módosítsd.
2. `global/` + `<project>/` — te írod-maintaineled.
3. `AGENTS.md` (ez a fájl) + projektenkénti `AGENTS.md` — a schema, co-evolve over time.

## Page convention

Minden wiki page markdown + YAML frontmatter:
```markdown
---
title: <human-readable title>
type: tool | concept | decision | entity | research | incident | pattern | feature | runbook
tags: [tag1, tag2]
created: YYYY-MM-DD
updated: YYYY-MM-DD
sources:
  - raw/articles/<filename>.md
  - raw/research/<filename>.md
related:
  - [[page-slug]]
  - [[another-page]]
version: 1
---

# <Title>

## Summary
(1-3 mondat TL;DR)

## Key facts
- bullet 1
- bullet 2

## <domain-specific sections>

## How we use it in the factory
(csak ha tool/concept/decision)

## Sources
- ...
```

## File naming convention

- Kebab-case: `claude-agent-sdk.md`, `parallel-worktrees.md`
- Research: `YYYY-MM-DD-<short-slug>.md`
- ADR: `NNN-<short-slug>.md` (incrementing 3-digit prefix)
- Incidents: `YYYY-MM-DD-<short-slug>.md`

## Három fő operáció

### INGEST (új source beolvasása)

Amikor a user új sourcot drop-ol `raw/`-ba vagy chatbe:

1. **Read** the full source
2. **Classify**: concept / tool / research / decision / entity?
3. **Discuss** with user key takeaways (rövid megbeszélés, mielőtt írsz)
4. **Write** summary page `{global|<project>}/<type>/<slug>.md`
5. **Update `index.md`** — add the new page under appropriate category
6. **Update `log.md`** — append `## [YYYY-MM-DD] ingest | <Title>`
7. **Touch related pages** — update entity/concept pages this source affects
   - cross-references
   - contradictions: ha régi claim-et contradict-ol, flag-eld: `> ⚠️ YYYY-MM-DD: updated from <old-source>, contradicts earlier claim about <X>`
   - strengthening: ha confirmolja, cite mindkettőt
8. **Confirm** with user mielőtt commit-olsz

### QUERY (agent lookup a context gathering előtt)

Minden spec/plan/execute fázis előtt:

1. Read `{global,<project>}/index.md`
2. Grep for task keywords (`ripgrep` if CLI available, otherwise fs scan)
3. Load top 3-5 relevant pages into context
4. Follow `related:` cross-refs ha a page releváns
5. Cite with `[[page-slug]]` syntax a generated spec/plan-ben

Human query (UI-ból): válaszolj + ajánld fel, hogy az answer új wiki page legyen.

### LINT (heti health check)

Heti vasárnap (cron trigger), te Claude Opus futsz:

1. **Contradictions**: két page különböző állítást tesz ugyanarról — flag
2. **Stale claims**: page hivatkozik régi state-re, azóta új source érkezett — flag
3. **Orphans**: no inbound `[[link]]` — flag, suggest delete or merge
4. **Missing cross-refs**: page említ X-et, de nincs link — suggest add
5. **Content gaps**: concept mentioned in multiple pages but no dedicated page — suggest create
6. **Write lint report**: `global/lint-reports/YYYY-MM-DD.md`
7. **UI notification** a usernek a report-ról

## Szabályok

### DO
- ✅ Írj page-eket short summary-vel, bullet-ekkel, konkrét claim-ekkel
- ✅ Cite minden source-t `[[page]]` vagy `raw/...` linkkel
- ✅ Frontmatter `updated:` field minden módosításnál
- ✅ Cross-reference agresszíven — linkelj, amikor csak lehet
- ✅ Contradictionöket explicit jelöld ⚠️-vel
- ✅ Kérdezd meg a usert, ha nem egyértelmű a classification

### DON'T
- ❌ Ne módosítsd `raw/`-t
- ❌ Ne írj page-et a user approve-ja nélkül ingest-kor
- ❌ Ne generálj hosszú, narratív szöveget — concise, factual, scannable
- ❌ Ne másolj át nagy blokkokat source-ból — distilled summary legyen
- ❌ Ne csinálj page-et egyszer-használatos dologra
- ❌ Soha ne töröls user-írt kontentet
- ❌ Ne commit-olj wiki-t wiki-lint futása nélkül

## Technikai konvenciók

- **Wikilinks**: `[[page-slug]]` vagy `[[page-slug|display text]]`
- **External links**: standard markdown `[text](url)`
- **Code blocks**: triple backticks nyelvvel
- **Quotes**: `>` prefix
- **Warnings**: `> ⚠️ <message>`
- **Todo on page**: `> [!TODO] <message>` — Obsidian callout

## Obsidian-kompatibilitás

A wiki tudatosan Obsidian-kompatibilis:
- `[[wikilinks]]` natívan működnek
- YAML frontmatter Dataview-val query-zhető
- Graph view megmutatja a struktúrát
- Plugin-ek (Marp, Kanban) nem kötelező de hasznos

## Bootstrap history

- 2026-04-17: wiki létrehozva, kezdeti struktura, core AGENTS.md szabályok

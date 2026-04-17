---
title: LLM Wiki Pattern
type: concept
tags: [knowledge-management, memex, obsidian, llm-maintained]
created: 2026-04-17
updated: 2026-04-17
sources:
  - raw/articles/llm-wiki-pattern.md
related:
  - [[claude-code]]
  - [[mcp]]
  - [[2026-04-17-ai-coding-state]]
version: 1
---

# LLM Wiki Pattern

## Summary

Perzisztens, LLM-karbantartott markdown knowledge base pattern. Az LLM reads raw sources + writes/maintains a compiled, cross-referenced wiki, ami hónapokig compound-ol. A user curate-ol source-oket és kérdéseket; az LLM minden bookkeeping-et vállal.

## Core idea (vs naive RAG)

- **RAG**: query-kor retrieve-eli a chunk-okat, mindig nulláról szintetizál
- **Wiki pattern**: source beolvasásakor distilled summary-t ír, cross-referenceli, updates existing pages → a tudás compound-ol, nem kell újra felfedezni

## 3 réteg architektúra

1. **Raw sources** (immutable) — articles, papers, chat exports, research dumps. LLM only reads.
2. **Wiki** (LLM-written) — markdown pages, YAML frontmatter, [[wikilinks]], index.md + log.md
3. **Schema** (AGENTS.md / CLAUDE.md) — mondja az LLM-nek, hogyan maintainelje. Co-evolves with user.

## Három operáció

- **Ingest**: new source → distilled page → index/log update → touch related pages
- **Query**: LLM reads index + drills → answers with citations (optionally file back as new page)
- **Lint**: periodic (weekly) contradictions / stale / orphan / gap detection

## Miért megéri?

- A bookkeeping-et (cross-refs, consistency) az LLM ingyen csinálja, human-nek 0 marginal cost
- Compound knowledge, nem chat-context-ban eldobott
- Obsidian graph view browsable
- Git-versioned markdown, free version history

## Alkalmazási területek

- Personal: journals, health, goals, articles → self-picture
- Research: deep-dive topics, papers over months
- Team/business: Slack/meeting/project docs feed-be, LLM maintaining
- Book companion, trip planning, competitive analysis, due diligence

## Factory-specifikus adaptáció

A factory minden projektnek ad egy per-project wiki scope-ot + egy global scope-ot. Minden spec/plan/execute agent query-zi a wikit a context gathering-kor, minden merge után a Wiki Writer agent update-el.

Részletek: lásd `ARCHITECTURE.md` 14. szekció.

## Tools

- **Obsidian** — vault-ként ráhúzható, graph view, Dataview plugin
- **Marp** — slide gen markdown-ból
- **qmd** — lokális markdown search (BM25 + vector + LLM rerank), MCP-ként is
- **ripgrep** — egyszerű keresésre
- **Obsidian Web Clipper** — browser extension, web → markdown → raw/

## Hivatkozott minta

Geoffrey Huntley blog (2026. jan.), Vannevar Bush Memex (1945) inspiráció.

## Sources

- A pattern leírása user által beküldve, raw: `raw/articles/llm-wiki-pattern.md`

## See also

- [[2026-04-17-ai-coding-state]] — említi a skills + wiki kombinációt mint 2026 mainstream-et

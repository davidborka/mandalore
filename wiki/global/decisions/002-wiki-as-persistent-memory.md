---
title: "ADR-002: Use LLM-maintained Wiki as persistent memory"
type: decision
tags: [adr, wiki, knowledge-base, memory, context]
created: 2026-04-17
updated: 2026-04-17
status: accepted
related:
  - [[llm-wiki-pattern]]
  - [[2026-04-17-ai-coding-state]]
version: 1
---

# ADR-002: LLM-maintained Wiki mint perzisztens memória

## Status
**Accepted** — 2026-04-17

## Context

A factory több projektet kezel hónapokig/évekig. Context window (100-200k token) elvész új conversationben. Kell egy compound-olódó tudás, amit az agentek query-znek execute előtt és update-elnek merge után.

Két alternatíva:
- **Vector DB (RAG)** — embedding-based retrieval, nulláról szintetizál minden query-kor
- **LLM-maintained Wiki** — compiled, cross-referenced markdown, az LLM maintain-el

## Decision

**LLM-maintained Wiki a primary knowledge store.** [[llm-wiki-pattern]] alapján. 3 réteg: raw sources (immutable), wiki pages (LLM-written), AGENTS.md (schema). Három fő operáció: ingest, query, lint.

Vector search (qmd) másodlagos eszközként, phase 2-ben jön.

## Consequences

### Positive
- **Compound knowledge** — hónapok alatt gazdagodik, nem elvész
- **Zero bookkeeping cost** — cross-refs, contradictions, updates ingyen (LLM írja)
- **Obsidian-kompatibilis** — user browse-olhat, graph view
- **Git-versioned** — history, branching, diff
- **Cross-project transfer** — global scope megoszt projektek között

### Negative
- **Kezdeti setup overhead** — AGENTS.md konvenciók, bootstrap pages
- **Wiki írás cost-olható** — minden merge-nél Opus fut
- **Stale risk** — ha a lint nem fut rendszeresen

### Mitigation
- Weekly lint (vasárnap), report UI-ba
- Stale flag-ek frontmatter `updated:` alapján
- Opus wiki writer compact prompt-okkal, nem verbose

## Alternatives considered

1. **Pure vector DB (Chroma/Weaviate/pgvector)** — elvetve: semmit nem compound-ol, minden query-re re-discover
2. **Nincs persistent memory, csak CLAUDE.md + git log** — elvetve: nem skálázható több projektre
3. **Notion / external docs** — elvetve: nem LLM-native, manuális maintenance

## References

- Geoffrey Huntley's LLM Wiki idea file (forrás a pattern-re)
- Bush, V. (1945). "As We May Think" (Memex)
- [[2026-04-17-ai-coding-state]] — említi a "structured note-taking + subagent-ek verifikációra" mint mainstream

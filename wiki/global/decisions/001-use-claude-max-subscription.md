---
title: "ADR-001: Use Claude Pro Max subscription (not Anthropic API)"
type: decision
tags: [adr, claude, cost, auth, transport]
created: 2026-04-17
updated: 2026-04-17
status: accepted
sources:
  - raw/research/2026-04-17-ai-coding-state-report.md
related:
  - [[claude-code]]
  - [[claude-agent-sdk]]
  - [[2026-04-17-ai-coding-state]]
version: 1
---

# ADR-001: Claude Pro Max subscription használata (nem Anthropic API)

## Status
**Accepted** — 2026-04-17

## Context

A factory nagy mennyiségű Claude-usage-ot generál: spec, plan, review, execute (escalation), wiki writer, wiki lint, security review. Egy 6+ órás autonóm run könnyen 2M+ tokenes fogyasztást jelent. Dolgozhatnánk per-token Anthropic API-val vagy a user Pro Max előfizetésével Claude Code CLI-n keresztül.

## Decision

**Minden Claude hívás a user Pro Max előfizetésén megy keresztül Claude Code CLI-n (headless mode) vagy Claude Agent SDK-n (subscription auth) át.**

Nincs `ANTHROPIC_API_KEY` az agent contextekben. Az auth OS keychain-ben, OAuth után (`claude login`).

## Consequences

### Positive
- **Fix költség**: $100/hó flat rate, nem explodálódik autonóm runoknál
- **Security**: nincs API key az agent contextben → nem exfiltrálható
- **Egyszerűsített auth**: OAuth egyszer, automatic renewal
- **Rate limit Max plan-nél nagyvonalú**, indie fejlesztőnek bőven elég

### Negative
- **Rate limit NEM végtelen** — nagy run közben beleütközhetünk
- **Watchdog kell** — kvóta-közelít → auto-pause
- **Nincs quota shortage-re failover-mechanism direkt az Anthropic felől** — saját escalation-layer Ollama-ra

### Mitigation
- Watchdog: `claude usage`-szerű polling, ha elérjük a 80%-os plan-usage-et, új Claude-taszk pauzálva
- Fallback: Qwen3-Coder-Next lokálisan, vagy lokális Qwen 2.5 Coder 32B
- Emergency mode: user beadhat egy ANTHROPIC_API_KEY-t escape-hatch-ként (külön config, nem default)

## Alternatives considered

1. **Anthropic Messages API pay-per-token** — elvetve: cost-predictability rossz, 6h run könnyen $50+
2. **OpenRouter claude routing** — elvetve: 10-20% markup, no Max-equivalent flat rate
3. **LiteLLM pass-through Anthropic** — elvetve: ugyanaz a per-token cost

## References

- [[2026-04-17-ai-coding-state]] — report említi az Anthropic limit-szigorítást + Steinberger átigazolás OpenAI-hoz
- Claude Code docs, subscription auth section

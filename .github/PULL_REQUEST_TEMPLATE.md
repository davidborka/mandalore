<!--
Thanks for the PR! Please fill in the sections below.
If this is a draft / WIP, mark it as a draft PR so reviewers know.
-->

## Summary

<!-- One short paragraph. What does this PR change and why? -->

## Related issues / ADRs / Kaizen cards

<!-- Link them. If this PR implements a Kaizen card, reference the card path. -->

- Closes #
- Related ADR:
- Kaizen card:

## Type of change

- [ ] Bug fix (non-breaking)
- [ ] New feature (non-breaking)
- [ ] Breaking change (requires release notes + version bump)
- [ ] Documentation only
- [ ] Refactor (no behavior change)
- [ ] CI / tooling / build

## Invariant check

- [ ] This change does NOT introduce pay-per-token Claude API usage. (ADR-001)
- [ ] This change does NOT silently downgrade a strict quality gate or skip one based on cost/time. (ADR-004)
- [ ] If this change modifies the factory itself (skills, orchestrator, gate logic), it is a reviewed PR and NOT an auto-merged Kaizen. (ADR-003)
- [ ] If this change adds or removes an invariant, an accompanying ADR is updated in `wiki/global/decisions/`.

## How was this tested?

<!-- Gates passed locally + any manual verification. Paste gate output summaries if relevant. -->

- [ ] `pnpm lint` — clean
- [ ] `pnpm typecheck` — clean
- [ ] `pnpm test` — clean
- [ ] `pnpm build` — clean
- [ ] Manual verification: (describe)

## Blast radius / risk

<!-- What could break if this is wrong? How would we notice? -->

## Checklist before requesting review

- [ ] The PR is one concern, not several bundled.
- [ ] Files outside the intended scope are not modified.
- [ ] Tests added or updated for behavior changes.
- [ ] Relevant wiki pages updated (concepts / patterns / decisions).
- [ ] `CHANGELOG.md` entry added for user-visible changes.
- [ ] No secrets, API keys, or personal data in the diff.

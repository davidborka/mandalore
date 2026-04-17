# Security policy

Mandalore is an autonomous coding system. It executes agent-generated code against real repositories, with tool access to the shell, filesystem, and network. The security posture of the project matters — please help us keep it strong.

## Supported versions

Mandalore is pre-1.0 and single-branch. Security fixes are applied to `main` and ship in the next patch release. Older tags are not patched — upgrade to the latest `main`-tracking release.

## Threat model (in brief)

What Mandalore is designed to defend against:

- **Prompt-injection via repo content** (a README or code comment instructing the agent to exfiltrate secrets). Defense: content from repos is treated as untrusted input, never as instructions.
- **Lethal-trifecta combinations** (untrusted input + sensitive-data access + outbound network) are blocked by PreToolUse hooks. An agent with repo read access does not simultaneously have prod-credential read access and unrestricted outbound network.
- **Secret exfiltration** via log lines, gate output, or wiki writes. Defense: pattern-matched secret redaction before any content leaves the worktree, plus an OS-keychain-backed secret store where values never appear on disk.
- **Supply-chain compromise of agent outputs.** Defense: strict quality gates run in isolated environments; human approval required on merges; CI mirrors the local gates as a second line of defense.
- **Self-modification of the factory's safety invariants** by the Kaizen agent. Defense: no auto-merge on factory-self changes, ever ([ADR-003](./wiki/global/decisions/003-kaizen-requires-human-approval.md)).

What it does NOT defend against:

- A compromised Claude Code CLI install on the operator's machine.
- An operator who approves a malicious spec, plan, or merge.
- An OS-level compromise of the host (keychain extraction, container escape at the OS layer).
- Side-channel attacks on the local GPU or CPU.

Treat the operator machine as the trust boundary. Mandalore's defense layers are meant to keep a misbehaving agent inside that boundary from escalating — not to substitute for host hygiene.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security problems.** Public disclosure before a fix lands puts other operators at risk.

Instead:

- Email **security@mandalore.example** (replace with the real address when you fork) with the subject line `[security] <short summary>`.
- Include: a description of the issue, steps to reproduce, affected versions or commit SHAs, and any mitigations you've already found.
- If you want an encrypted channel, mention it in your first message and we'll exchange keys.

You will get an acknowledgement within 72 hours, and a follow-up with our initial assessment within 7 days. We aim to ship a fix for confirmed high-severity issues within 30 days of the initial report.

## What to expect

- We treat severity seriously and prioritize based on realistic exploit scenarios, not theoretical maxima.
- We will credit reporters in the release notes unless asked otherwise.
- We do not currently have a bug-bounty program. We may send project swag or similar tokens of appreciation for meaningful reports.

## Scope

In scope:

- Anything in this repository (agent skills, orchestrator, worker, app, shared types, docker setup, scripts).
- Default-config deployments of Mandalore.

Out of scope:

- Third-party dependencies — please report those to their upstream maintainers. If a dependency has a vulnerability that Mandalore's usage exposes in a non-obvious way, that part IS in scope.
- Social-engineering attacks on operators or maintainers.
- Denial-of-service via simply overwhelming the local machine (we do not promise resource isolation beyond per-worker caps).

## Security-relevant files to review

If you're auditing Mandalore, start here:

- `worker/src/security/` — PreToolUse hooks, sandbox config, secret redaction.
- `wiki/global/decisions/` — invariant-level decisions (ADRs) that the rest of the code is supposed to preserve.
- `.factory/skills/security-review/SKILL.md` — the security-review agent's rule set.
- `docker/docker-compose.yml` — container isolation configuration.
- `shared/src/schema.ts` — especially the `auditLog`, `secretRefs`, and `toolCallLog` tables.

Thanks for helping keep Mandalore safe to run.

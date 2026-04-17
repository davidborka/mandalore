# scripts/publish.ps1
#
# One-shot bootstrap for publishing Mandalore as a public GitHub repo under
# the operator's account. Idempotent-ish: safe to re-run if the first attempt
# failed mid-way.
#
# What it does:
#   1. Removes any stale / corrupt .git directory (optional, prompts first).
#   2. git init on branch `main` with the operator as author.
#   3. Stages everything honouring .gitignore.
#   4. Creates the initial commit with a clear message.
#   5. Runs `gh repo create` (public, topics set) and pushes main.
#
# Prerequisites on the host:
#   - PowerShell 5.1 or PowerShell 7+ (both work; ASCII-only script)
#   - git >= 2.30
#   - gh CLI, logged in as the intended user (`gh auth status`)
#
# Usage (from repo root):
#   pwsh scripts/publish.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\publish.ps1
#   pwsh scripts/publish.ps1 -RepoName mandalore -GhUser david0borka
#   pwsh scripts/publish.ps1 -Private   # if you want it private first

[CmdletBinding()]
param(
    [string]$RepoName = "mandalore",
    [string]$GhUser   = "david0borka",
    [string]$AuthorName  = "David Borka",
    [string]$AuthorEmail = "david0borka@gmail.com",
    [switch]$Private,
    [switch]$Force
)

$ErrorActionPreference = "Stop"

# Resolve repo root (the directory containing this script's parent).
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot
Write-Host "[>>] Repo root: $RepoRoot" -ForegroundColor Cyan

# --- 0. Sanity: tools present ------------------------------------
foreach ($tool in @("git", "gh")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "$tool is not on PATH. Install it before running this script."
    }
}

$ghStatus = gh auth status 2>&1 | Out-String
if ($ghStatus -notmatch "Logged in to github.com") {
    $msg = "gh is not authenticated. Run: gh auth login  (choose HTTPS + browser) first."
    $msg += [Environment]::NewLine + [Environment]::NewLine + "Output was:" + [Environment]::NewLine + $ghStatus
    throw $msg
}
Write-Host "[>>] gh authenticated OK" -ForegroundColor Cyan

# --- 1. Wipe stale .git if present -------------------------------
if (Test-Path .git) {
    if (-not $Force) {
        $ans = Read-Host "An existing .git/ directory was found. Remove and re-init? [y/N]"
        if ($ans -notmatch '^[Yy]') { throw "Aborted by user." }
    }
    Write-Host "[>>] Removing stale .git/" -ForegroundColor Yellow
    # -Force handles read-only files that Windows sometimes leaves behind.
    Remove-Item -Recurse -Force .git
}

# --- 2. git init on main -----------------------------------------
Write-Host "[>>] git init (branch: main)" -ForegroundColor Cyan
git init -b main | Out-Null

# Local-only config - does NOT touch the operator's global settings.
git config user.name  $AuthorName
git config user.email $AuthorEmail
git config core.autocrlf false
git config core.safecrlf warn

# --- 3. Stage + initial commit -----------------------------------
Write-Host "[>>] Staging tracked files (respecting .gitignore)" -ForegroundColor Cyan
git add -A

# Show summary of what's about to be committed.
$trackedCount = (git diff --cached --name-only | Measure-Object -Line).Lines
Write-Host "[>>] $trackedCount files staged" -ForegroundColor Cyan

$commitMessage = @'
chore: initial public release (v0.1.0-alpha)

Mandalore -- Multi-project Autonomous Native Developer with Adaptive LLM
Orchestration, Review & Evaluation. Local-first autonomous coding factory.

This commit ships the docs, architecture, ADRs (001-004), quality-gate
schema, and the foundational worker layer:

  - shared package: Drizzle schema (17 tables) + enums + Zod types
  - worker: config, db client (SQLite WAL), audit logger, ID generator,
    LLM router with escalation chain, LiteLLM + Claude Code CLI clients,
    keytar-backed secret vault, git worktree manager
  - app (Next.js): shell, project switcher, theme, shadcn primitives
  - infra: docker-compose (LiteLLM + Redis), CI (lint/typecheck/test/
    build/pnpm-audit/gitleaks), dependabot, issue/PR templates
  - docs: README, ARCHITECTURE, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT,
    NOTICE (Disney/Lucasfilm non-affiliation), LICENSE (Apache-2.0),
    CHANGELOG, three-loops + Ralph + Kaizen pattern docs, AI Scrum vision

Status: v0.1.0-alpha WIP. Agent runtime, gates pipeline, Ralph executor,
Kaizen scheduler, and most UI pages are not yet implemented.
'@

Write-Host "[>>] Creating initial commit" -ForegroundColor Cyan
git commit -m $commitMessage | Out-Null

# --- 4. Create GitHub repo ---------------------------------------
#
# Every `gh` command below can legitimately write progress to stderr even
# when it succeeds (git push progress, GraphQL 404s, etc.). Under Windows
# PowerShell 5.1 with EAP=Stop, that stderr becomes a terminating
# NativeCommandError before any redirection takes effect. For this whole
# block we set EAP=Continue and check $LASTEXITCODE ourselves.
$savedEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"
try {
    $visibility = if ($Private) { "--private" } else { "--public" }
    $fullName = "$GhUser/$RepoName"

    # Does the repo already exist on GitHub?
    $repoExists = $false
    try {
        & gh repo view $fullName --json name *>$null
        if ($LASTEXITCODE -eq 0) { $repoExists = $true }
    } catch { $repoExists = $false }

    if ($repoExists) {
        Write-Host "[>>] Repo $fullName already exists on GitHub. Adding remote + pushing." -ForegroundColor Yellow
        & git remote add origin "https://github.com/$fullName.git" *>$null
        & git push -u origin main
        if ($LASTEXITCODE -ne 0) { throw "git push failed (exit $LASTEXITCODE)" }
        Write-Host "[OK] Pushed to https://github.com/$fullName" -ForegroundColor Green
    }
    else {
        Write-Host "[>>] Creating GitHub repo $fullName ($visibility)" -ForegroundColor Cyan
        $desc = "Local-first autonomous AI coding factory. Claude Max subscription + Ollama. Strict gates, Ralph loop, Kaizen 1%/day. WIP alpha."
        & gh repo create $fullName `
            $visibility `
            --description $desc `
            --source . `
            --remote origin `
            --push
        if ($LASTEXITCODE -ne 0) {
            throw "gh repo create failed (exit $LASTEXITCODE). Check network / gh auth / rate limit."
        }

        # --- 5. Set topics -------------------------------------------
        $topics = @(
            "ai", "coding-agent", "llm", "claude", "ollama", "autonomous",
            "local-first", "kaizen", "ralph-loop", "spec-driven-development",
            "nextjs", "fastify", "typescript", "sqlite", "drizzle"
        )
        Write-Host "[>>] Setting topics" -ForegroundColor Cyan
        & gh repo edit $fullName --add-topic ($topics -join ",") *>$null
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[warn] Setting topics returned exit $LASTEXITCODE (non-fatal)" -ForegroundColor Yellow
        }

        # Enable Issues + Discussions (default on, but make it explicit).
        & gh repo edit $fullName --enable-issues=true --enable-discussions=true *>$null
        # Ignore exit code here - Issues/Discussions are usually already enabled.

        Write-Host ""
        Write-Host "[OK] Published: https://github.com/$fullName" -ForegroundColor Green
    }
}
finally {
    $ErrorActionPreference = $savedEAP
}
Write-Host ""
Write-Host "Next steps you may want to do by hand:"
Write-Host "  - Settings -> Branches -> add protection rule on 'main' (require PR + status checks)"
Write-Host "  - Settings -> Secrets and variables -> Actions -> add any CI secrets"
Write-Host "  - Pin the repo on your GitHub profile if you want"

#!/usr/bin/env pwsh
# Mandalore — első setup script Windows-ra
# Usage: pwsh scripts/setup.ps1

$ErrorActionPreference = "Stop"
$factoryRoot = Split-Path -Parent $PSScriptRoot
Set-Location $factoryRoot

Write-Host "=== Mandalore setup ===" -ForegroundColor Cyan
Write-Host "Factory root: $factoryRoot"
Write-Host ""

# ─── 1. Pre-flight checks ────────────────────────────────────
Write-Host "[1/8] Pre-flight checks..." -ForegroundColor Yellow

$checks = @(
    @{ Cmd = "git"; Name = "Git"; Install = "winget install --id Git.Git" },
    @{ Cmd = "node"; Name = "Node.js"; Install = "winget install --id OpenJS.NodeJS.LTS" },
    @{ Cmd = "pnpm"; Name = "pnpm"; Install = "npm install -g pnpm" },
    @{ Cmd = "docker"; Name = "Docker Desktop"; Install = "winget install --id Docker.DockerDesktop" },
    @{ Cmd = "claude"; Name = "Claude Code CLI"; Install = "winget install --id Anthropic.ClaudeCode (után: claude login)" },
    @{ Cmd = "ollama"; Name = "Ollama"; Install = "winget install --id Ollama.Ollama" },
    @{ Cmd = "gh"; Name = "GitHub CLI"; Install = "winget install --id GitHub.cli" }
)

$missing = @()
foreach ($c in $checks) {
    if (Get-Command $c.Cmd -ErrorAction SilentlyContinue) {
        Write-Host "  ✓ $($c.Name)" -ForegroundColor Green
    } else {
        Write-Host "  ✗ $($c.Name) -> $($c.Install)" -ForegroundColor Red
        $missing += $c.Name
    }
}

if ($missing.Count -gt 0) {
    Write-Host ""
    Write-Host "Telepítsd a hiányzó eszközöket, majd futtasd újra." -ForegroundColor Red
    exit 1
}

# ─── 2. Claude Code auth check ────────────────────────────────
Write-Host ""
Write-Host "[2/8] Claude Code authentication check..." -ForegroundColor Yellow
$whoami = claude whoami 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ✗ Claude Code nincs authentikálva." -ForegroundColor Red
    Write-Host "    Futtasd: claude login" -ForegroundColor Yellow
    Write-Host "    Szükséges: Claude Pro Max előfizetés." -ForegroundColor Yellow
    exit 1
}
Write-Host "  ✓ $whoami" -ForegroundColor Green

# ─── 3. Directory struktura ────────────────────────────────────
Write-Host ""
Write-Host "[3/8] Factory directory structure..." -ForegroundColor Yellow
$dirs = @(
    "projects", "storage/logs", "storage/artifacts", "secrets",
    "wiki/global/concepts", "wiki/global/tools", "wiki/global/decisions",
    "wiki/global/patterns", "wiki/global/incidents", "wiki/global/research", "wiki/global/skills",
    "wiki/raw/articles", "wiki/raw/research", "wiki/raw/docs", "wiki/raw/skills"
)
foreach ($d in $dirs) {
    $p = Join-Path $factoryRoot $d
    if (-not (Test-Path $p)) {
        New-Item -ItemType Directory -Path $p -Force | Out-Null
    }
}
Write-Host "  ✓ Directories ready"

# ─── 4. .env.mandalore.local ────────────────────────────────────
Write-Host ""
Write-Host "[4/8] Environment config..." -ForegroundColor Yellow
$envExample = Join-Path $factoryRoot ".env.mandalore.example"
$envLocal = Join-Path $factoryRoot ".env.mandalore.local"
if (-not (Test-Path $envLocal)) {
    Copy-Item $envExample $envLocal
    Write-Host "  ✓ .env.mandalore.local létrehozva (szerkeszd ki a GITHUB_TOKEN + VERCEL_TOKEN-t)" -ForegroundColor Green
} else {
    Write-Host "  ✓ .env.mandalore.local már létezik"
}

# ─── 5. pnpm install ──────────────────────────────────────────
Write-Host ""
Write-Host "[5/8] pnpm install..." -ForegroundColor Yellow
pnpm install
if ($LASTEXITCODE -ne 0) { throw "pnpm install failed" }
Write-Host "  ✓ Dependencies installed" -ForegroundColor Green

# ─── 6. Docker compose (LiteLLM + Redis) ──────────────────────
Write-Host ""
Write-Host "[6/8] Docker services..." -ForegroundColor Yellow
docker compose -f docker/docker-compose.yml up -d
if ($LASTEXITCODE -ne 0) { throw "docker compose failed" }
Start-Sleep -Seconds 5
Write-Host "  ✓ LiteLLM (:4000) + Redis (:6379) running" -ForegroundColor Green

# ─── 7. Ollama running + pull primary model ───────────────────
Write-Host ""
Write-Host "[7/8] Ollama + model pulls..." -ForegroundColor Yellow
$ollamaPs = Get-Process ollama -ErrorAction SilentlyContinue
if (-not $ollamaPs) {
    Start-Process ollama -ArgumentList "serve" -WindowStyle Hidden
    Start-Sleep -Seconds 3
}
Write-Host "  ⏳ Pulling qwen3-coder (~20GB, ez tart egy ideig)..." -ForegroundColor Yellow
ollama pull qwen3-coder
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ⚠ Qwen3-Coder pull failed, folytatjuk de később futtasd: ollama pull qwen3-coder" -ForegroundColor Yellow
} else {
    Write-Host "  ✓ qwen3-coder ready" -ForegroundColor Green
}

# ─── 8. DB migration ──────────────────────────────────────────
Write-Host ""
Write-Host "[8/8] Database migration..." -ForegroundColor Yellow
pnpm -F @mandalore/worker run drizzle:push
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ⚠ Drizzle push failed — a worker csomag még nincs készen, kihagyjuk" -ForegroundColor Yellow
} else {
    Write-Host "  ✓ SQLite schema applied" -ForegroundColor Green
}

Write-Host ""
Write-Host "=== Setup complete ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Következő lépés:" -ForegroundColor White
Write-Host "  pnpm dev"
Write-Host ""
Write-Host "Utána nyisd meg: http://localhost:3000" -ForegroundColor Green

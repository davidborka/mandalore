#!/usr/bin/env pwsh
# Letölti a factory által használt Ollama modelleket.
# Összesen ~100GB, 30-60 perc internettől függően.
# Használat: pwsh scripts/pull-models.ps1

$models = @(
    @{ Name = "qwen3-coder"; Size = "~20GB"; Purpose = "Default execute (agentic coding)" },
    @{ Name = "qwen2.5-coder:32b"; Size = "~20GB"; Purpose = "Frontend-heavy (Tailwind/shadcn)" },
    @{ Name = "codestral:25.12"; Size = "~13GB"; Purpose = "FIM autocomplete" },
    @{ Name = "deepseek-r1:14b"; Size = "~9GB"; Purpose = "Reasoning / debug" },
    @{ Name = "qwen2.5-coder:1.5b"; Size = "~1GB"; Purpose = "Fast autocomplete fallback" }
)

Write-Host "=== Ollama model pulls ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Összesen ~65GB lemezterület, 30-60 perc letöltés." -ForegroundColor Yellow
Write-Host ""

foreach ($m in $models) {
    Write-Host "  → $($m.Name) ($($m.Size)) - $($m.Purpose)"
}
Write-Host ""
$confirm = Read-Host "Folytassuk? [y/N]"
if ($confirm -ne "y") { exit 0 }

foreach ($m in $models) {
    Write-Host ""
    Write-Host "Pulling $($m.Name)..." -ForegroundColor Yellow
    ollama pull $m.Name
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  ⚠ Failed: $($m.Name) — folytatjuk" -ForegroundColor Red
    } else {
        Write-Host "  ✓ $($m.Name)" -ForegroundColor Green
    }
}

Write-Host ""
Write-Host "=== Modellek készen állnak ===" -ForegroundColor Green
Write-Host "Listázás: ollama list"

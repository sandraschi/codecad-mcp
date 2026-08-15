# start.ps1 - codecad-mcp full stack (backend :11082 + frontend :11083)
param(
    [switch]$Headless,
    [switch]$BackendOnly,
    [switch]$NoBrowser
)
$ErrorActionPreference = "Stop"
$ScriptRoot = Split-Path -Parent $PSCommandPath
$BackendPort = 11082
$FrontendPort = 11083
$Host.UI.RawUI.WindowTitle = "codecad-mcp - backend :$BackendPort / frontend :$FrontendPort"

if (-not $Headless) {
    Write-Host ""
    Write-Host "  CodeCAD MCP" -ForegroundColor Cyan
    Write-Host "  BACKEND   http://127.0.0.1:$BackendPort   (REST /api, MCP /mcp)" -ForegroundColor Gray
    Write-Host "  FRONTEND  http://127.0.0.1:$FrontendPort  (webapp UI)" -ForegroundColor Gray
    Write-Host ""
}

function Require-Command {
    param([string]$Name, [string]$WingetId)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        Write-Host "Installing $Name via winget..." -ForegroundColor Yellow
        winget install --id $WingetId -e --accept-source-agreements --accept-package-agreements
        $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                    [System.Environment]::GetEnvironmentVariable("PATH", "User")
    }
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "$Name not available after install - restart the terminal and retry"
    }
}

Require-Command uv "astral-sh.uv"
if (-not $BackendOnly) {
    Require-Command bun "Oven-sh.Bun"
    Require-Command node "OpenJS.NodeJS.LTS"
}

Get-NetTCPConnection -LocalPort $BackendPort -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Get-NetTCPConnection -LocalPort $FrontendPort -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }

$BackendJob = Start-Job -Name "codecad-backend" -ScriptBlock {
    param($Root, $Port)
    Set-Location $Root
    $env:MCP_PORT = "$Port"
    $env:MCP_HOST = "127.0.0.1"
    uv run python -m codecad_mcp
} -ArgumentList $ScriptRoot, $BackendPort

for ($i = 0; $i -lt 120; $i++) {
    try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:$BackendPort/api/health" -TimeoutSec 2 -UseBasicParsing -ErrorAction SilentlyContinue
        if ($r.StatusCode -eq 200) { Write-Host "Backend up on :$BackendPort" -ForegroundColor Green; break }
    } catch { }
    Start-Sleep 1
}

if ($BackendOnly) {
    Write-Host "Backend-only mode. Press Ctrl+C to stop." -ForegroundColor Cyan
    while ($true) { Start-Sleep 60 }
}

$WebRoot = Join-Path $ScriptRoot "web_sota"
if (-not (Test-Path "$WebRoot\node_modules")) {
    Push-Location $WebRoot
    bun install
    Pop-Location
}
Start-Process -NoNewWindow -FilePath "bun" -ArgumentList "run", "dev" -WorkingDirectory $WebRoot

for ($i = 0; $i -lt 60; $i++) {
    try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:$FrontendPort" -TimeoutSec 2 -UseBasicParsing -ErrorAction SilentlyContinue
        if ($r.StatusCode -eq 200) { Write-Host "Frontend up on :$FrontendPort" -ForegroundColor Green; break }
    } catch { }
    Start-Sleep 1
}

if (-not $NoBrowser -and -not $Headless) {
    Start-Process "http://127.0.0.1:$FrontendPort"
}

while ($true) {
    if ($BackendJob.State -eq "Completed" -or $BackendJob.State -eq "Failed") {
        Receive-Job $BackendJob
        break
    }
    Start-Sleep 2
}

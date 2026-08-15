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

function Resolve-Tool {
    param([string]$Name, [string[]]$KnownPaths)
    foreach ($p in $KnownPaths) { if (Test-Path $p) { return $p } }
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

function Require-Command {
    param([string]$Name, [string]$WingetId, [string[]]$KnownPaths)
    $resolved = Resolve-Tool $Name $KnownPaths
    if ($resolved) { return $resolved }
    $winget = Resolve-Tool "winget" @("$env:LOCALAPPDATA\Microsoft\WindowsApps\winget.exe")
    if ($winget) {
        Write-Host "Installing $Name via winget..." -ForegroundColor Yellow
        & $winget install --id $WingetId -e --accept-source-agreements --accept-package-agreements
        $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                    [System.Environment]::GetEnvironmentVariable("PATH", "User")
        $resolved = Resolve-Tool $Name $KnownPaths
    }
    return $resolved
}

$uvPath = Require-Command "uv" "astral-sh.uv" @("$env:USERPROFILE\.local\bin\uv.exe")
if (-not $uvPath) {
    Write-Host "uv not found. Install from https://docs.astral.sh/uv/ or winget: astral-sh.uv" -ForegroundColor Red
    exit 1
}

$bunPath = $null
if (-not $BackendOnly) {
    $bunPath = Require-Command "bun" "Oven-sh.Bun" @("$env:USERPROFILE\.bun\bin\bun.exe")
    $nodePath = Require-Command "node" "OpenJS.NodeJS.LTS" @(
        "$env:ProgramFiles\nodejs\node.exe",
        "$env:ProgramFiles(x86)\nodejs\node.exe"
    )
    if (-not $bunPath) {
        Write-Host "bun not found and could not be installed - continuing backend-only." -ForegroundColor Yellow
        $BackendOnly = $true
    }
    if (-not $nodePath) {
        Write-Host "node not found and could not be installed - continuing backend-only." -ForegroundColor Yellow
        $BackendOnly = $true
    }
}

# Port zombie clearing
Get-NetTCPConnection -LocalPort $BackendPort -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Get-NetTCPConnection -LocalPort $FrontendPort -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }

# Backend
$BackendJob = Start-Job -Name "codecad-backend" -ScriptBlock {
    param($Root, $Port, $UvPath)
    Set-Location $Root
    $env:MCP_PORT = "$Port"
    $env:MCP_HOST = "127.0.0.1"
    $VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
    if (Test-Path $VenvPy) { & $VenvPy -m codecad_mcp } else { & $UvPath run python -m codecad_mcp }
} -ArgumentList $ScriptRoot, $BackendPort, $uvPath

for ($i = 0; $i -lt 90; $i++) {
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

# Frontend deps + dev server
$WebRoot = Join-Path $ScriptRoot "web_sota"
if (-not (Test-Path "$WebRoot\node_modules")) {
    Push-Location $WebRoot
    & $bunPath install
    Pop-Location
}
Start-Process -NoNewWindow -FilePath $bunPath -ArgumentList "run", "dev" -WorkingDirectory $WebRoot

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


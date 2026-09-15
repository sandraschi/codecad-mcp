# pack-mcpb.ps1 - MCPB pack with wipe+recopy and 3-4-100 prompt verification.
param([switch]$SkipVerify)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$RepoName = "codecad-mcp"
$Version = "0.1.0"

# Resolve the mcpb CLI: PATH first, then bunx, then npx (never assume it is global).
function Resolve-Mcpb {
    $cmd = Get-Command mcpb -ErrorAction SilentlyContinue
    if ($cmd) { return @{ Exe = $cmd.Source; Pre = @() } }

    $bunx = Join-Path $env:USERPROFILE ".bun\bin\bunx.exe"
    if (Test-Path $bunx) { return @{ Exe = $bunx; Pre = @("@anthropic-ai/mcpb") } }

    $npx = Get-Command npx -ErrorAction SilentlyContinue
    if ($npx) { return @{ Exe = $npx.Source; Pre = @("--yes", "@anthropic-ai/mcpb") } }

    throw "mcpb CLI not found. Install with: bun install -g @anthropic-ai/mcpb"
}

# 1. Wipe + recopy src/ -> mcpb/src/  (never pack a stale local twin)
if (Test-Path "$Root\mcpb") { Remove-Item "$Root\mcpb" -Recurse -Force }
New-Item -ItemType Directory -Force -Path "$Root\mcpb\src" | Out-Null
Copy-Item "$Root\src\*" "$Root\mcpb\src\" -Recurse -Force

# Strip build dross that must never ship
Get-ChildItem "$Root\mcpb" -Recurse -Directory -Filter "__pycache__" -ErrorAction SilentlyContinue |
    Remove-Item -Recurse -Force
Get-ChildItem "$Root\mcpb" -Recurse -Include "*.pyc", "*.bak", "*.bak.*" -File -ErrorAction SilentlyContinue |
    Remove-Item -Force

# 2. Copy manifest + assets + docs
New-Item -ItemType Directory -Force -Path "$Root\mcpb\assets\prompts" | Out-Null
Copy-Item "$Root\manifest.json" "$Root\mcpb\manifest.json" -Force
Copy-Item "$Root\assets\icon.png" "$Root\mcpb\assets\icon.png" -Force -ErrorAction SilentlyContinue
Copy-Item "$Root\assets\prompts\*" "$Root\mcpb\assets\prompts\" -Force
foreach ($doc in @("README.md", "CHANGELOG.md")) {
    if (Test-Path "$Root\$doc") { Copy-Item "$Root\$doc" "$Root\mcpb\$doc" -Force }
}

# 3. Verify 3-4-100
if (-not $SkipVerify) {
    $sys = (Get-Content "$Root\assets\prompts\system.md" -Raw).Split(' ').Count
    $usr = (Get-Content "$Root\assets\prompts\user.md" -Raw).Split(' ').Count
    $ex = (Get-Content "$Root\assets\prompts\examples.json" -Raw | ConvertFrom-Json).Count
    Write-Host "system.md: $sys words (min 3000)" -ForegroundColor Cyan
    Write-Host "user.md:   $usr words (min 4000)" -ForegroundColor Cyan
    Write-Host "examples:  $ex entries (min 100)" -ForegroundColor Cyan
    if ($sys -lt 3000 -or $usr -lt 4000 -or $ex -lt 100) {
        throw "3-4-100 prompt gate FAILED"
    }
    Write-Host "3-4-100 gate PASSED" -ForegroundColor Green
}

# 4. Verify the bundle can import itself with ONLY mcpb/src on sys.path
$probe = & "uv" run python -c "import sys, importlib.util as u; sys.path.insert(0, r'mcpb\src'); s = u.find_spec('codecad_mcp'); print(s.origin if s else 'NOT FOUND'); raise SystemExit(0 if (s and 'mcpb' in s.origin) else 1)"
Write-Host "bundle self-import: $probe" -ForegroundColor Cyan
if ($LASTEXITCODE -ne 0) { throw "mcpb/src layout is flattened - codecad_mcp must resolve inside mcpb/src" }

# 5. Pack
$mcpb = Resolve-Mcpb
Push-Location "$Root\mcpb"
try {
    $out = "dist\$RepoName-v$Version.mcpb"
    if ($mcpb.Pre.Count -gt 0) {
        & $mcpb.Exe @($mcpb.Pre + @("pack", ".", $out))
    } else {
        & $mcpb.Exe pack . $out
    }
    if ($LASTEXITCODE -ne 0) { throw "mcpb pack failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}
Write-Host "Pack complete: $Root\mcpb\dist\$RepoName-v$Version.mcpb" -ForegroundColor Green

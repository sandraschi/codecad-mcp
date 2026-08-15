# pack-mcpb.ps1 - MCPB pack with wipe+recopy and 3-4-100 prompt verification.
param([switch]$SkipVerify)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$RepoName = "codecad-mcp"

# 1. Wipe + recopy src/ -> mcpb/src/
if (Test-Path "$Root\mcpb") { Remove-Item "$Root\mcpb" -Recurse -Force }
New-Item -ItemType Directory -Force -Path "$Root\mcpb\src" | Out-Null
Copy-Item "$Root\src\*" "$Root\mcpb\src\" -Recurse -Force

# 2. Copy manifest + assets
New-Item -ItemType Directory -Force -Path "$Root\mcpb\assets\prompts" | Out-Null
Copy-Item "$Root\manifest.json" "$Root\mcpb\manifest.json" -Force
Copy-Item "$Root\assets\icon.png" "$Root\mcpb\assets\icon.png" -Force -ErrorAction SilentlyContinue
Copy-Item "$Root\assets\prompts\*" "$Root\mcpb\assets\prompts\" -Force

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

# 4. Pack
Push-Location "$Root\mcpb"
mcpb pack . "dist\$RepoName-v0.1.0.mcpb"
Pop-Location
Write-Host "Pack complete: $Root\mcpb\dist\$RepoName-v0.1.0.mcpb" -ForegroundColor Green

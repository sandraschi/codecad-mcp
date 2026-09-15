set windows-shell := ["powershell.exe", "-NoProfile", "-Command"]

# --- Dev loop ---
serve:
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File start.ps1

backend:
    uv run python -m codecad_mcp

# Bootstrap: dev deps + git pre-commit hook + web deps
bootstrap:
    uv sync --extra dev
    uv run pre-commit install
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" install
    Write-Host "Pre-commit hooks installed." -ForegroundColor Green

test:
    uv run pytest tests/ -q

lint:
    uv run ruff check src/ tests/ scripts/
    uv run ruff format --check src/ tests/ scripts/
    uv run pyright src/

fmt:
    uv run ruff check --fix src/ tests/ scripts/
    uv run ruff format src/ tests/ scripts/

# --- Webapp ---
web-install:
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" install

web-dev:
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run dev

lint-web:
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run biome:ci

fix-web:
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run biome

tsc:
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run typecheck

e2e:
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run e2e

# Pre-Tauri browser walk (CUA webapp test)
cua-webapp-test:
    uv run python scripts/cua-webapp-test.py --config scripts/cua-webapp-config.json --output-dir cua-reports

# --- Packaging ---
mcpb-pack:
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/pack-mcpb.ps1

# --- CI (local mirror of .github/workflows/ci.yml) ---
ci: lint test
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" install
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run typecheck
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run biome:ci
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run build

# Five-gate certification alias
certify: ci
    Write-Host "All gates green (ruff, pyright, pytest, tsc, biome)." -ForegroundColor Green

gates-green: certify

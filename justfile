set windows-shell := ["powershell.exe", "-NoProfile", "-Command"]

# --- Dev loop ---
serve:
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File start.ps1

backend:
    uv run python -m codecad_mcp

test:
    uv run pytest tests/ -q

lint:
    uv run ruff check src/ tests/
    uv run ruff format --check src/ tests/

fmt:
    uv run ruff check --fix src/ tests/
    uv run ruff format src/ tests/

# --- Webapp ---
web-install:
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" install

web-dev:
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run dev

# --- Packaging ---
mcpb-pack:
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/pack-mcpb.ps1

# --- CI (local mirror of .github/workflows/ci.yml) ---
ci: lint test
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" install
    Set-Location web_sota; & "$env:USERPROFILE\.bun\bin\bun.exe" run build

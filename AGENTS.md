# codecad-mcp — Agent Guide

## Overview

Parametric CAD as code. Mechanical parts are build123d Python source; the server
compiles them in an isolated subprocess, validates the geometry, and exports STEP
for manufacturing. FastMCP 3.4.4. Ports **11082** (backend) / **11083** (webapp).

The depot (`parts/`) holds the user's parts, not source code — it is gitignored.

## Standards

- FastMCP 3.4.4+ portmanteau pattern — `cad_*` tools dispatch on `operation`
- Responses: `{success, message, ...}`; errors carry `error_type` and, where
  actionable, `recovery_options`
- Dual transport: stdio + HTTP (`MCP_PORT` → uvicorn, streamable HTTP at `/mcp`)
- Tool annotations, `app=True` Prefab cards, `output_schema` on all tools
- See `mcp-central-docs/standards/`

## Key Files

| File | Purpose |
|------|---------|
| `src/codecad_mcp/runner.py` | Isolated subprocess executor (AST allowlist, `-I`, 60s timeout) |
| `src/codecad_mcp/depot.py` | SQLite index + versioned part files |
| `src/codecad_mcp/llm_providers.py` | Provider registry, discovery, chat/SSE proxy |
| `src/codecad_mcp/server.py` | FastMCP + FastAPI, REST, lifespan (mcp_http pattern) |
| `src/codecad_mcp/tools/cad_part.py` | Part CRUD |
| `src/codecad_mcp/tools/cad_export.py` | STEP/STL/3MF/DXF/GLTF/SVG |
| `src/codecad_mcp/tools/admin.py` | help / status / shutdown |
| `src/codecad_mcp/tools/prefab_cards.py` | Prefab UI cards |
| `docs/BUILD123D_PATTERNS.md` | Load-bearing LLM cheatsheet |

## HTTP daemon + stdio

The server is **stateful** (SQLite depot under `parts/`).

- **stdio** (default): `uv run python -m codecad_mcp` — what MCP clients use.
  No port is bound.
- **HTTP**: set `MCP_PORT=11082` → uvicorn serves REST `/api/*` **and** MCP
  streamable HTTP at `/mcp`. The webapp needs this mode.
- There is **no** separate daemon/service. `fleet-start.config.ps1` runs the
  HTTP mode in the foreground of the launcher (`Kind = 'uvicorn-web-app'`).
- Because both modes share `parts/codecad.db`, do not run stdio and HTTP against
  the same `CODECAD_PARTS_DIR` while a long write is in flight.

Probe env vars: `MCP_PORT`, `MCP_HOST`, `CODECAD_PARTS_DIR`.

## Quick Ref

```powershell
just bootstrap   # dev deps + pre-commit hook + web deps
just test        # pytest (49 cases, incl. STEP round-trip + every export format)
just lint        # ruff + pyright
just ci          # lint + test + tsc + biome + webapp build
just serve       # start.ps1
just cua-webapp-test   # browser walk against the dev stack
```

## Critical rules

- NEVER exec user source in-process — always the runner subprocess
- build123d 0.11: exporters are **functions** (`export_step`, `export_stl`,
  `export_gltf`). There is no `export_3mf` / `export_dxf` — this repo writes 3MF
  itself and uses `section()` + `ExportDXF` for DXF. Re-imported shapes must be
  wrapped in `Compound` before export.
- `Solid.drawing_view()` is the orthographic-projection API (build123d 0.15+;
  `project_to_viewport` is deprecated);
  `ExportSVG` takes **no** `view_planes` argument.
- `prefab_ui` components are pydantic models built with the **context-manager**
  pattern. `Row` has no `label`/`value` fields; `Div` takes no positional arg.
- `ctx.sample()` takes `system_prompt=`, not `system=`, and `messages` must be
  `SamplingMessage` objects.
- Watertight = OCCT `is_manifold` (trimesh fallback)
- Tool registration at import — `tools/__init__.py` + `mcp.tool(...)` in `server.py`
- `import_step` returns static geometry (no parametric reconstruction)


## Fleet rules: line endings and branches

- Line endings are LF only (UTF-8, no BOM); only `.bat` and `.cmd` keep CRLF. The repo's
  `.gitattributes` (`* text=auto eol=lf`) and `.editorconfig` enforce this; do not remove or
  loosen them. If a tool wrote CRLF, convert your own files back to LF before committing, and
  never commit a whole-file line-ending diff.
- One trunk: work on the default branch. Do not leave `agent/*`, feature or WIP branches behind.
  If a risky change needs isolation, use a short-lived branch or worktree, rebase it onto the
  trunk, merge it and delete it before you finish.
- Before pushing, `git fetch` and rebase onto the remote trunk. Never force-push the trunk.
- Full rules: `mcp-central-docs/templates/agent_kit/AGENTS.md` and
  `mcp-central-docs/standards/GIT_AND_GITHUB.md`.

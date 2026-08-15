# codecad-mcp — Agent Guide

## Overview

Parametric CAD via build123d (code-as-CAD). FastMCP 3.4.4. Parts are Python
source executed in an isolated subprocess. Ports **11082/11083**.

## Standards

- FastMCP 3.4.4+ portmanteau pattern — `cad_*` tools dispatch on `operation`
- Responses: `{success, message, ...}`; errors carry `error_type`
- Dual transport: stdio + HTTP (`MCP_PORT` → uvicorn, streamable HTTP at /mcp)
- See `mcp-central-docs/standards/`

## Key Files

| File | Purpose |
|------|---------|
| `src/codecad_mcp/runner.py` | Isolated subprocess executor (AST allowlist, `-I`, 60s timeout) |
| `src/codecad_mcp/depot.py` | SQLite + versioned part files |
| `src/codecad_mcp/server.py` | FastMCP + FastAPI, REST, lifespan (mcp_http pattern) |
| `src/codecad_mcp/tools/cad_part.py` | Part CRUD |
| `src/codecad_mcp/tools/cad_export.py` | STEP/STL/3MF/DXF/GLTF/SVG |
| `docs/BUILD123D_PATTERNS.md` | Load-bearing LLM cheatsheet |

## Quick Ref

```powershell
just test     # pytest (18+, incl. STEP round-trip)
just lint     # ruff
just serve    # start.ps1
```

## Critical rules

- NEVER exec user source in-process — always the runner subprocess
- build123d 0.11: exporters are functions (`export_step`, `export_stl`);
  re-imported shapes export reliably wrapped in `Compound`
- Watertight = OCCT `is_manifold` (trimesh fallback)
- Tool registration at import — `tools/__init__.py` + `mcp.add_tool()`
- `import_step` returns a Solid; exports wrap in Compound

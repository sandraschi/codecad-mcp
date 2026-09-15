# Troubleshooting

## Part creation

| Symptom | Cause | Fix |
|---------|-------|-----|
| `No 'result' defined` | Source never binds `result` | End the source with `result = <your object>` |
| `Import not allowed: os` | Import allowlist | Only build123d, math, and numpy may be imported |
| `TimeoutError` after 60s | Execution budget exceeded | Simplify the part; fewer booleans, lower tessellation |
| `exec_error` with a traceback | Runtime error inside the source | Read the traceback; check dimensions and operation order |
| `watertight: false` | Non-manifold geometry | Avoid coincident faces; use boolean subtraction rather than overlapping solids |
| Fillet/chamfer compile error | OCCT refuses the radius on that geometry | Reduce the radius, or reorder so the edge is clean first |
| `solid not valid` | Self-intersecting boolean result | Check operands overlap cleanly; simplify the cut |
| Empty `list` | Depot empty, or wrong `CODECAD_PARTS_DIR` | Create a part; check `parts/` exists at the repo root |

## Export

| Symptom | Cause | Fix |
|---------|-------|-----|
| `Failed to write STEP file` | Exporting a re-imported shape without wrapping | The server wraps in `Compound` automatically — retry, then report if persistent |
| DXF returns an error | No planar XY cross-section at mid-height | Export STEP or STL instead |
| `technical_drawing` error | Shape produced no visible projected edges | Export STEP/STL and view in a CAD tool |
| 3MF file rejected by a slicer | Malformed OPC package | The 3MF is a zip with `[Content_Types].xml`, `_rels/.rels`, `3D/3dmodel.model` — verify all three exist |
| Empty / tiny STL | Deflection too coarse for the geometry | Lower `linear_deflection` (e.g. 0.05) |

## Render

| Symptom | Cause | Fix |
|---------|-------|-----|
| No preview image | Render returned no `thumbnail_b64` | Check the error banner; ensure the part's STEP exists |
| Preview is a flat silhouette | Mesh projection, not a shaded render | Expected in v0.1 — OCP offscreen rendering is on the roadmap |

## Chat and the agentic workflow

| Symptom | Cause | Fix |
|---------|-------|-----|
| Chat returns an error | No local LLM reachable | Start Ollama (`ollama serve`) or configure a provider on Settings |
| `Sampling unavailable` from `cad_agentic_workflow` | Host does not support sampling | Use `cad_library` + `cad_part` manually |
| Model dropdown empty | Provider not detected or has no models pulled | `ollama pull <model>`, then Test on Settings |
| Cloud provider shows "set OPENAI_API_KEY" | No key exported | Export the key, or stay local |

## Webapp

| Symptom | Cause | Fix |
|---------|-------|-----|
| Dashboard shows `MOCK` badges | Backend has not answered `/api/capabilities` | Start the backend; badges clear automatically |
| Backend dot red | Nothing listening on `:11082` | `Get-NetTCPConnection -LocalPort 11082` to see the holder |
| New REST endpoint 404s | A stale backend is holding the port | `start.ps1` launches uvicorn **without** `--reload` — restart the stack |
| Port already in use | Previous instance still listening | `Get-NetTCPConnection -LocalPort 11082,11083 \| Stop-Process -Id {OwningProcess} -Force` |
| Blank page | Vite or backend down | Check both ports; check the browser console |
| Inbox / Apps Hub empty | No parts yet, or fleet registry not found | Expected on a fresh install; Apps Hub reads `mcp-central-docs/operations/WEBAPP_PORTS.md` |

## Install

| Symptom | Cause | Fix |
|---------|-------|-----|
| First `uv sync` hangs for minutes | Downloading the ~250 MB OCP/OCCT wheel | Wait — one-time cost |
| `uv: command not found` | uv not installed | `winget install astral-sh.uv`, or use `start.bat` |
| `bun: command not found` | Bun not installed | `winget install Oven-sh.Bun` |
| `.venv` import errors after edits | Stale non-editable install | `uv pip install -e .` then re-run tests |

## Diagnostics

- Webapp: **Logs** page (filter by level, search, export) — backed by
  `GET /api/logs?level=&search=`
- REST: `GET /api/v1/diagnostics` (tool list, system info)
- Runtime truth: `GET /api/capabilities`
- MCP: `codecad_admin(operation="status")`
- FastAPI auto-docs: `http://127.0.0.1:11082/docs`

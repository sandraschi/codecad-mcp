# CLAUDE.md - codecad-mcp

Parametric CAD as code. Mechanical parts are build123d Python source; the server
compiles them in an isolated subprocess, validates, and exports STEP. FastMCP
3.4.4+, ports 11082 (backend) / 11083 (webapp).

Behavioral rules inherited from `C:\Users\sandr\.claude\CLAUDE.md` (fleet global).

## Repo-specific rules

- User part source executes ONLY in the isolated runner subprocess
  (`python -I -m codecad_mcp.runner <src> <outdir>`): AST import allowlist
  (build123d/math/numpy), jailed workdir, 60s timeout. Never `exec` in-process.
- Source must bind the finished object to `result`, in millimetres.
- build123d 0.11 API: exporters are **functions** (`export_step`, `export_stl`,
  `export_gltf`, `export_brep`). There is no `export_3mf` / `export_dxf` - 3MF is
  written here as an OPC zip and DXF uses `section()` + `ExportDXF`. Re-imported
  shapes must be wrapped in `Compound` before export. Orthographic projection is
  `Solid.drawing_view()` (not the deprecated `project_to_viewport`); `ExportSVG` takes no `view_planes`.
- `prefab_ui` components are pydantic models built with the context-manager
  pattern. `Row` has no `label`/`value` fields; `Div` takes no positional arg.
- `ctx.sample()` takes `system_prompt=` (not `system=`) and `SamplingMessage`
  objects in `messages`.
- Read `docs/BUILD123D_PATTERNS.md` before generating build123d source.
- Portmanteau pattern: extend existing `cad_*` tools with a new `operation` enum
  value; no new atomic tools without a reason.
- Return `{success, message, ...}`; failures carry `error_type` and, where
  actionable, `recovery_options`.
- The `parts/` depot is gitignored runtime output, not source. Tests create real
  parts; a populated depot is expected.
- `start.ps1` runs uvicorn **without** `--reload` - backend edits need a stack
  restart. If a new endpoint 404s, check the port holder before the code.
- The skill (`src/codecad_mcp/skills/codecad-expert/SKILL.md`) mirrors the tool
  guide - keep it in sync.

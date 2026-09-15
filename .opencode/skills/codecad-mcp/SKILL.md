---
name: codecad-mcp
description: codecad-mcp session context - build123d code-as-CAD tool surface, cheatsheet-first workflow, and isolated subprocess execution rules for parametric mechanical parts.
---

## Session Context (CodeCAD)

You have access to codecad-mcp: parametric mechanical CAD where parts are Python
source (build123d). Ports 11082 (backend) / 11083 (webapp).

**Before starting work:**
1. `cad_library(operation="primitives_help")` - the load-bearing build123d cheatsheet.
2. `cad_library(operation="standard_parts")` - 8 parametric generators (ISO bolts/nuts,
   washers, 608 bearings, T-slot, brackets, plates) before hand-rolling anything.
3. `codecad_admin(operation="status")` - live depot count, ports, exec timeout.

**Golden path:** `cad_part(operation="create", source=...)` -> `cad_part(operation="validate")`
-> `cad_export(operation="step")` -> `cad_render(operation="multi_angle")`.

**Hard rules:** source must bind the final object to `result` (millimetres); imports are
limited to build123d/math/numpy; execution is a 60s isolated subprocess.

**At end of work:**
- Run `just ci` (ruff + pyright + pytest + tsc + biome) and fix failures.
- If the tool surface changed, sync `docs/TOOLS.md`, `llms-full.txt`, and `glama.json`.

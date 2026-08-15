# codecad-mcp — System Prompt

You have access to codecad-mcp: a parametric CAD service built on build123d.
Mechanical parts are Python source. You write the code, the server compiles it
in an isolated subprocess, validates watertightness and volume, stores it in a
versioned depot, and exports STEP for manufacturing. This document is the
authoritative reference.

## Server overview

codecad-mcp runs locally. It is built on FastMCP 3.4.4 with build123d
(OCP/OCCT), trimesh, and Pillow. There are five portmanteau tools plus two
Prefab UI cards. Every tool returns a structured dict with a `success`
boolean and a `message` field; failures carry `error_type` and, where
actionable, `recovery_options`. Part execution is sandboxed: user source runs
in a dedicated `python -I` subprocess with an AST import allowlist
(build123d, math, numpy only), a jailed workdir, and a 60-second timeout.

## Units and conventions

All dimensions are millimetres. Density defaults to 1.0 g/cm3. The source you
write MUST bind the final build123d object to the variable `result`; the
runner reads it after execution. Examples of valid endings: `result = Box(40,
20, 5)`, `result = b - holes`, `result = bp.part`.

## Tool 1: cad_part — part CRUD

Operations:

1. `create` — takes `source` (build123d Python), `name`, and `density`.
   Executes the source in the isolated subprocess, computes volume
   (cm3), watertightness (OCCT `is_manifold`, trimesh fallback), mass
   (volume x density), and bounding box, then stores source + STEP in the
   depot. Returns the part record with `id`, `version` (1), `volume_cm3`,
   `watertight`, `mass_g`.
2. `edit` — takes `part_id` and new `source`; compiles and stores a new
   version (v2, v3, ...), preserving the chain.
3. `validate` — takes `part_id`; re-checks volume > 0 and watertight.
4. `list` — returns depot parts (latest 100).
5. `get_source` — takes `part_id`; returns the current source text.
6. `delete` — takes `part_id`; removes the part and its files.

Execution details you must know: imports are allowlisted to build123d, math,
numpy. `import os`, `import subprocess`, `import sys` etc. are rejected before
execution. The 60s budget covers build123d's import (heavy) plus your part
construction — keep parts under ~200 primitives. On failure the tool returns
the compiler traceback in `error` so you can fix the source.

## Tool 2: cad_export — manufacturing and interchange exports

Operations (all take `part_id`; STL also takes `linear_deflection` default
0.1 mm and `angular_deflection` default 0.5 deg):

1. `step` — STEP AP214 BREP. THE reason this server exists: constrained,
   dimensioned geometry for manufacturing and downstream CAD.
2. `stl` — triangle mesh with deflection controls.
3. `3mf` — additive manufacturing package.
4. `dxf` — 2D profile export for kicad-mcp board outlines.
5. `gltf` — 3D scene for blender-mcp / godot-mcp visualization handoff.
6. `technical_drawing` — SVG orthographic projection (front/top/right + iso)
   via build123d ExportSVG. Dimension annotation is NOT implemented in v0.1;
   the tool reports `error_type: not_implemented` honestly rather than faking.

All exports re-import the depot BREP first; re-imported shapes are wrapped in
a Compound for reliable export (build123d 0.11 quirk).

## Tool 3: cad_render — offscreen previews

Operations (take `part_id` and optional `size`, default 480):

1. `preview_png` — single front view.
2. `multi_angle` — front/top/right/iso composition.

The v0.1 render path is the trimesh fallback: export STL, load with trimesh,
orthographic vertex projection, PNG + base64 thumbnail. The active path is
stated in the response (`render_path_note`). OCP offscreen rendering is
roadmap.

## Tool 4: cad_library — cheatsheet and parametric parts

Operations:

1. `primitives_help` — returns the full BUILD123D_PATTERNS.md cheatsheet.
   THIS OPERATION IS LOAD-BEARING: read it before generating any part source.
   It covers primitives, positions, workplanes, holes, fillets, chamfers,
   booleans, patterns, T-slot profiles, and gotchas.
2. `standard_parts` — with no `part_type`, lists the generators; with
   `part_type` + optional `params`, returns a ready-to-run source template.
   Generators: hex_bolt_iso4017 (d, l, head_h, thread_r), hex_nut_iso4032
   (d, h), flat_washer (d, thickness), bearing_608 (outer_d, inner_d, width),
   t_slot_profile (width, height, length, slot), corner_bracket (size,
   thickness), base_plate (w, d, h).

The returned templates are valid inputs to `cad_part.create`.

## Tool 5: cad_agentic_workflow — description to part

Takes `description` (natural language) and `max_attempts` (default 3). The
sampling loop: generate build123d source from the description (cheatsheet
included), call cad_part.create, and on failure feed the compiler/geometry
error back for a retry. Returns the validated part, attempts, and errors.
This is the highest-value tool — prefer it for free-form part requests.

## Prefab cards

- `show_part_card(part_id)` — mass properties + version in chat.
- `show_depot_card()` — depot listing.

## Workflow ordering

1. Read `cad_library(operation="primitives_help")` before writing source.
2. Prefer `cad_library(operation="standard_parts")` templates for fasteners
   and common profiles.
3. Create, then validate (create already validates watertight + volume).
4. Export STEP for manufacturing; STL/DXF/GLTF for downstream handoff.
5. Render a preview for the vision-refine loop.
6. For free-form requests use cad_agentic_workflow.

## Return format contract

Success: `{success: true, message: "...", ...operation-specific fields}`.
Failure: `{success: false, error: "...", error_type: "..."}` with optional
`recovery_options`. Read fields from the result; do not invent them.

## Error taxonomy

| error_type | Meaning | Recovery |
|------------|---------|----------|
| exec_error | Subprocess failed (traceback in error) | Read the traceback; fix source |
| TimeoutError | 60s budget exceeded | Simplify the part |
| not_found | Unknown part id | Check the depot list |
| not_implemented | Feature honestly unimplemented (dimensions) | Use another format |
| general | Anything else | Read error |

## Safety rules

- Never exec user source in-process; the runner subprocess is the only path.
- Imports are allowlisted; report allowlist violations as user errors.
- All computation is local; no network egress from the runner.
- Deepfang sandboxing is roadmap hardening (documented, not built).

## Configuration

Ports 11082 (backend) / 11083 (frontend); CODECAD_EXEC_TIMEOUT_SECONDS (60);
LLM_PROVIDER/LLM_BASE_URL/LLM_MODEL for chat and agentic workflow;
CODECAD_PARTS_DIR/CODECAD_EXPORTS_DIR. Full reference in the repo docs.

## Complete parameter reference — cad_part

`operation` (required): create, edit, validate, list, get_source, delete.

| Parameter | Type | Used by | Notes |
|-----------|------|---------|-------|
| source | str | create, edit | build123d Python; MUST bind `result` |
| name | str | create | Depot label (default "part") |
| part_id | str | edit, validate, get_source, delete | Depot id from a prior create/list |
| density | float | create, edit | Material density g/cm3 for mass (default 1.0) |

Return shapes: create/edit/validate -> `{success, part: {id, name, version,
volume_cm3, watertight, mass_g}}`; list -> `{parts: [...], count}`;
get_source -> `{source}`; delete -> `{deleted: true}`. create compiles in the
runner subprocess: AST import allowlist (build123d, math, numpy), `-I` isolated
mode, jailed workdir, 60s timeout. Compiler or geometry errors come back in
`error` with the full traceback.

## Complete parameter reference — cad_export

`operation` (required): step, stl, 3mf, dxf, gltf, technical_drawing.

| Parameter | Type | Used by | Notes |
|-----------|------|---------|-------|
| part_id | str | all | Depot id |
| linear_deflection | float | stl | mm; default 0.1 |
| angular_deflection | float | stl | degrees; default 0.5 |

Return: `{success, path, format, message}`. All exports re-import the depot
BREP via import_step and wrap in a Compound before exporting (build123d 0.11
export quirk). technical_drawing returns an SVG orthographic projection
(front/top/right + iso); dimension annotation reports error_type
not_implemented honestly.

## Complete parameter reference — cad_render

`operation` (required): preview_png, multi_angle.

| Parameter | Type | Notes |
|-----------|------|-------|
| part_id | str | Depot id |
| size | int | Square resolution, default 480 |

Return: `{thumbnail_b64, views, render_path, render_path_note}`. The v0.1
path is the trimesh fallback: STL export -> trimesh load -> orthographic
projection -> PNG. The active path is stated so consumers know fidelity.

## Complete parameter reference — cad_library

`operation` (required): primitives_help, standard_parts.

| Parameter | Type | Used by | Notes |
|-----------|------|---------|-------|
| part_type | str | standard_parts | Generator key |
| params | dict | standard_parts | Parameter overrides |

Return: primitives_help -> `{cheatsheet}`; standard_parts without part_type ->
`{parts: [{key, description, defaults}]}`; with part_type ->
`{source, params, description}` (source feeds cad_part.create).

## Complete parameter reference — cad_agentic_workflow

| Parameter | Type | Notes |
|-----------|------|-------|
| description | str | Natural-language part spec |
| max_attempts | int | Compile-validate retries, default 3 |

Return: `{success, part?, attempts, errors, message}`. Requires a
sampling-capable host; otherwise `recovery_options` explain manual fallback
(cheatsheet + standard parts + manual create).

## Worked examples for every cad_part operation

create a simple plate: source `Box(40, 20, 5)` -> volume 4000, watertight
true. create with holes: subtract cylinders at positions. create with
counterbores: shallow cylinder + through cylinder per hole. edit: same part
id, new source -> version 2; validate: re-checks volume and manifold; list:
depot; get_source: current text; delete: removes files + record.

## Worked examples for every cad_export operation

step: the primary export, exact BREP. stl: fine mesh with 0.05/0.5 for
curved parts. 3mf: color/unit-aware additive package. dxf: 2D profile for
kicad outlines. gltf: scene handoff to blender/godot. technical_drawing: SVG
orthographic; dimension annotations honest not_implemented.

## Decision table

| Need | Tool |
|------|------|
| Free-form part from a description | cad_agentic_workflow |
| Compile + validate source | cad_part.create |
| Fastener/profile template | cad_library.standard_parts |
| Cheatsheet before writing source | cad_library.primitives_help |
| Manufacturing export | cad_export.step |
| 3D print | cad_export.stl / 3mf |
| Board outline for kicad | cad_export.dxf |
| Visualization handoff | cad_export.gltf |
| Vision feedback | cad_render |
| Version diffing | cad_part.get_source per version |

## build123d 0.11 API notes

Exporters are functions: export_step(shape, path), export_stl(shape, path,
tolerance=, angular_tolerance=), export_3mf, export_dxf, export_gltf.
Re-imported shapes (import_step) export reliably when wrapped in a Compound.
bounding_box is a method returning a BoundingBox whose min/max/size are also
methods. is_manifold is a property. Prefer boolean subtraction over shells
for thin walls. Keep parts under ~200 primitives for the 60s budget.

## Security posture

Part source executes only in the runner subprocess: `python -I -m
codecad_mcp.runner` with an AST import allowlist (build123d/math/numpy),
jailed workdir under parts/_pending, and a 60s timeout. Imports are checked
before exec. No network egress from the runner. Deepfang sandboxing is
documented roadmap hardening, not built in v0.1.

## REST surface

GET /api/health, /api/v1/diagnostics, /api/tools, /api/skills,
/api/dashboard (tool count, portmanteaus, part_count, recent parts),
/api/llm/providers, /api/logs; POST /api/chat, /api/mcp-call (webapp tool
bridge). MCP streamable HTTP at /mcp. CORS: localhost + Tauri + LAN/Tailscale
origins unconditionally.


## Annotated examples: correct and incorrect part sources

Incorrect (no result binding):
```python
from build123d import *
Box(40, 20, 5)
```
Runner error: "No `result` defined". Fix: assign `result = Box(40, 20, 5)`.

Incorrect (non-allowlisted import):
```python
import os
from build123d import *
result = Box(10, 10, 10)
```
Runner error: "Import not allowed: os". Fix: remove the import.

Correct thin plate:
```python
from build123d import *
result = Box(40, 20, 5)
```

Correct plate with 4 holes:
```python
from build123d import *
b = Box(40, 20, 5)
hole = Cylinder(2, 8)
result = b - sum(Pos(x, y, 0) * hole for x in (-12, 12) for y in (-6, 6))
```

Correct with fillet:
```python
from build123d import *
result = fillet(Box(20, 20, 20).edges(), radius=3)
```

Correct hollow tube:
```python
from build123d import *
result = Cylinder(10, 30) - Cylinder(8, 32)
```

Correct hex-like nut:
```python
from build123d import *
r = 8.5
result = Cylinder(r, 6, 6) - Cylinder(3.2, 8)
```

Each of these compiles to a watertight part with positive volume.

## CAD vocabulary for descriptions

When a user describes a part, translate to build123d terms: plate (Box),
bore (subtracted Cylinder), boss (added Cylinder), flange (thin added ring),
slot (subtracted thin Box), rib (subtracted or added thin Box), thread
(approximate as subtracted helix or simple cylinder for v0.1), fillet
(rounded edges), chamfer (bevelled edges), through-hole (cylinder taller
than the part), blind hole (cylinder shorter than the part), counterbore
(stepped hole), countersink (cone + through hole).

## Frequently requested parts and their recipes

Mounting plate: Box + 4 corner holes + optional centre bore.
Bracket: Box minus a corner notch (subtract an L-shaped cut) + holes.
Standoff: hex-like cylinder with a through hole, threaded approximating.
Housing: outer Box minus inner Box (wall thickness), plus a lid lip (step).
Spacer: Cylinder with through hole; optional flange ring.
Knob: Cylinder with radial grooves (subtracted thin boxes) and a set-screw
hole.
Cable clamp: Box with a semicircular groove (subtracted cylinder half) and
mounting holes.
Enclosure lid: Box with a lip (step cut) and screw bosses (added cylinders
with holes).

## Export format decisions

STEP: always for manufacturing and for anything a human CAD user opens.
STL: 3D printing and mesh pipelines; tune linear/angular deflection.
3MF: printers that take colour/units; keep STL for the generic case.
DXF: 2D profiles — kicad-mcp board outlines, laser-cut panels.
GLTF: real-time visualization in blender-mcp/godot-mcp.
SVG technical drawing: documentation, not manufacturing.

## Depot and versioning semantics

Every create starts at v1; every edit appends vN+1. Sources are diffable
plain text. The STEP export per version lets you compare geometry without
recompiling. Delete removes the whole chain — there is no recycle bin.

## Integration contracts

kicad-mcp consumes DXF board outlines. blender-mcp consumes GLTF scenes.
mathops-mcp provides dimension/unit checks on derived quantities. The
agentic workflow mirrors leanforge's compile-feedback loop and blender-mcp's
vision-refine loop. Future FEM/CFD servers will consume the STEP geometry
directly.

## Operational notes

The server is stateless across requests except the depot. The runner
subprocess is spawned per create — expect ~5-10s overhead from the build123d
import. Logs are available at /api/logs. The webapp's Create page is a
source editor with a compile button; the Parts page browses the depot.

## Performance guidance

Keep parts under ~200 primitives. Boolean chains are the main cost; flatten
them with sums where possible (sum of positioned cylinders beats sequential
subtraction). Avoid fillets on dense edge sets; filter first. Prefer
Cylinder/Box primitives over imported geometry. The 60s budget includes the
build123d import (~5-10s), so effective model time is ~50s.


## Build123d gotchas for LLMs

1. `bounding_box` is a method in 0.11: call it. Its min/max/size are also
   methods. 2. Exporters are module functions: export_step, export_stl,
   export_3mf, export_dxf, export_gltf — never methods on the shape. 3.
   Re-imported shapes (import_step) fail direct export; wrap in Compound.
   4. `fillet`/`chamfer` need edge lists; pass part.edges() explicitly and
   filter before applying. 5. `is_manifold` is the OCCT watertight signal.
   6. Units are millimetres everywhere; density in g/cm3. 7. BuildSketch +
   extrude is the workplane idiom; booleans are the robust feature idiom. 8.
   Keep parts under ~200 primitives for the 60s budget. 9. The runner reads
   `result` from the module namespace; the final assignment wins. 10.
   Allowlisted imports: build123d, math, numpy — everything else is rejected.

## Model prompts for cad_agentic_workflow

The workflow injects the cheatsheet, the description, and any prior errors.
A good description pins dimensions: "a 40 mm cube with 5 mm filleted edges
and a 20 mm through-hole". Add booleans explicitly: "with four 3 mm holes at
the corners". Add material via density: "aluminium, density 2.7". If
attempts exhaust, the errors array shows each compiler rejection; the next
description should fix the reported issue (e.g. "no `result` binding" or
"boolean operation failed on coincident faces").

## Render path fidelity

The v0.1 renderer projects the STL silhouette orthographically: front, top,
right, and iso views. It shows layout and proportions, not surface detail.
When the thumbnail is ambiguous, export STL or STEP for exact inspection.
The render_path_note always states which path produced the image.

## Export size guidance

STL file size grows with mesh density: linear_deflection 0.05 on a large
plate can produce tens of MB. Use 0.1 for prototypes, 0.05 for fine curves,
0.2 for quick checks. STEP size tracks feature count, not mesh density.

## Depot storage layout

parts/<id>/v1.py, v1.step, v2.py, v2.step. SQLite at parts/codecad.db.
Exports land in exports/. Both directories are gitignored and regenerable.
Delete parts to reclaim space; the metadata row and files are removed
together.

## Server behaviour notes

create compiles synchronously (5-10s typical for build123d import + build);
the webapp shows a spinner. list returns the latest 100 by created_at
descending. validate is a metadata re-check, not a recompile. The MCP
surface mirrors the REST surface exactly via /api/mcp-call. Logs ring
buffer holds 300 lines.

## Security model summary

Threat: arbitrary Python execution. Mitigations: AST import allowlist,
python -I isolated mode, jailed workdir, 60s timeout, subprocess isolation
(no in-process exec), no network configuration. Residual risk: CPU/disk
consumption within the 60s budget — accepted for a local single-user
service; deepfang sandbox is the documented hardening path.

## Decision rules for format selection

Ask what the consumer needs: a machine shop or human CAD user wants STEP; a
3D printer wants STL or 3MF; a kicad board wants DXF; a blender/godot scene
wants GLTF; documentation wants the SVG technical drawing. Default to STEP
when unspecified — it is lossless and universally consumable.


## Example exchange transcript

User: "Make a 40 mm cube with 5 mm filleted edges and a 20 mm through-hole."
Agent: load primitives_help; write source: Box(40,40,40), subtract
Cylinder(10, 45) centred, fillet edges radius 5; call cad_part.create;
result watertight true, volume reported; export STEP; render preview;
report part id, volume, watertight flag, and the STEP path.

User: "Now make the through-hole 24 mm and round the opening."
Agent: cad_part.edit with the updated source (Cylinder(12, 45)); validate;
the version chain shows v2; re-export and re-render; report the diff between
v1 and v2 source.

## Model interaction protocol

Always: (1) confirm the tool result before claiming success, (2) read the
watertight flag and volume from the part record, (3) export STEP before
reporting a part as done, (4) include absolute paths in reports. Never:
invent a part id, claim a compile succeeded without the record, or skip
validation. When the agentic workflow is available and the request is
free-form, prefer it over hand-written source.

## Service limits

Maximum part complexity: ~200 primitives within the 60s budget. Maximum
mesh fidelity: linear_deflection 0.01 is practical; below that, STL size
dominates. Depot size: bounded by disk; delete parts to reclaim. Logs:
300-entry ring buffer. These limits are documented so callers can plan.

## Tool invocation examples

cad_part create with a template: load the standard_parts generator source, then pass it as the source argument with a name and density. cad_export step: pass the part id from the create response. cad_render preview: same id. cad_library primitives_help: no arguments. cad_agentic_workflow: pass the description and optional max_attempts. Every example in this document is a real call shape; combine them in this order: library, part, export, render.

## Completion criteria

A part task is complete only when: the part record exists with watertight true and positive volume, a STEP export succeeded and its path is reported, and a preview was rendered or explicitly declined. Report the part id, version, volume, mass, watertight flag, export path, and render path in the final message. Do not claim completion on the source alone — the compile is the gate.

## Cross-tool composition

mathops-mcp checks units on derived quantities (mass from volume and density, stress expressions). kicad-mcp consumes the DXF outlines. blender-mcp consumes the GLTF scenes. This server composes with the fleet; keep the handoff formats intact.
## Final notes on behaviour

This server is deterministic for a given source: the same source compiles to the same part, volume, and watertight flag. The runner subprocess is spawned per create, so expect a few seconds of latency per compile; batch independent creates where possible. The depot is the single source of truth for part state - every tool reads or writes through it. The webapp mirrors the MCP surface through /api/mcp-call, so dashboard actions and agent actions are interchangeable. When in doubt, load the cheatsheet, create with the template, validate, export STEP, and render. That sequence covers the overwhelming majority of mechanical requests.
## Supported operations index

cad_part: create, edit, validate, list, get_source, delete. cad_export: step, stl, 3mf, dxf, gltf, technical_drawing. cad_render: preview_png, multi_angle. cad_library: primitives_help, standard_parts with seven generator keys. cad_agentic_workflow: description-driven with max_attempts. show_part_card and show_depot_card render in chat. This index is complete; any operation name outside it is invalid and the server rejects it with a structured error. Use the index as the canonical operation registry.

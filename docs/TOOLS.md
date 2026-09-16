# Tools Reference

Eight tools. Six are portmanteaus dispatching on `operation`; every tool returns
`{success, message, ...}` and failures carry `error_type`. The cheatsheet is
[docs/BUILD123D_PATTERNS.md](BUILD123D_PATTERNS.md).

**Hard contract:** source must bind the finished object to `result`, in
millimetres, importing only build123d / math / numpy.

## cad_part — part CRUD

| Op | Inputs | Output |
|----|--------|--------|
| `create` | source, name?, density? | part record (id, volume, watertight, mass) |
| `edit` | part_id, source | new version (vN+1), version chain kept |
| `validate` | part_id | checks: volume>0, watertight, mass |
| `list` | — | depot parts (latest 100) |
| `get_source` | part_id | current source text |
| `delete` | part_id | removed |

Execution: dedicated `python -I` subprocess, AST import allowlist
(build123d/math/numpy), jailed workdir, 60s timeout. Scratch dirs under
`parts/_pending/` are removed after every run.

## cad_export

| Op | Output | Notes |
|----|--------|-------|
| `step` | .step | manufacturing BREP (the reason this server exists) |
| `stl` | .stl | tolerance 0.1 mm / 0.5 deg (configurable) |
| `3mf` | .3mf | additive manufacturing package |
| `dxf` | .dxf | 2D cross-section outline — kicad-mcp board outlines |
| `gltf` | .gltf | blender-mcp / godot-mcp handoff |
| `technical_drawing` | .svg ×4 | front/top/right/iso; dimensions honest `not_implemented` |

Implementation notes (verified against build123d 0.11):

- STEP/STL/GLTF use the build123d **function** exporters (`export_step`,
  `export_stl`, `export_gltf`). Re-imported shapes are wrapped in `Compound`
  before export.
- 3MF is written directly as an OPC zip — build123d 0.11 has **no** `export_3mf`,
  and trimesh's writer needs extra deps.
- DXF uses `section(shape, Plane.XY, height=mid_z)` → `ExportDXF`. If the part
  has no planar XY cross-section at mid-height it returns an honest error.
- `technical_drawing` uses `Solid.project_to_viewport()` per view →
  layered `ExportSVG` (visible edges black, hidden edges dashed grey). Returns
  `paths` keyed by view. **Not** a single sheet, and **no** dimensions.

## cad_render

| Op | Output | Notes |
|----|--------|-------|
| `preview_png` | PNG (base64) | single front view |
| `multi_angle` | PNG (base64) | front/top/right/iso composed 2×2 |

Mesh projection only (STL → orthographic → PNG). No GPU, no GL context. The
response states the active render path in `render_path_note`.

## cad_library

| Op | Output |
|----|--------|
| `primitives_help` | the full BUILD123D_PATTERNS.md cheatsheet (**read this first**) |
| `templates` | with `part_type`: runnable source you can edit. Without: the template list + defaults |

Three parameterised starter templates, each teaching a distinct build123d pattern:

| Key | Defaults | Teaches |
|-----|----------|---------|
| `mounting_plate` | w 80, d 60, h 5, hole_d 4.5, inset 8 | `Box` + `Pos` placement + boolean subtract in a loop |
| `corner_bracket` | arm 60, thickness 5, width 30, hole_d 4.5 | union of two plates + holes on different axes |
| `t_slot_profile` | width 20, height 20, length 100, slot 6 | multi-cut boolean on a prismatic body |

`standard_parts` is accepted as a legacy alias of `templates`.

**These are starting points, not a parts catalogue.** Commodity hardware — bolts,
nuts, washers, bearings — is deliberately **not** modelled here. Download a
certified STEP from McMaster-Carr, TraceParts, or GrabCAD instead. Modelling an
ISO 4017 bolt by hand produces a worse part than the free certified one, and the
templates only exist to show idiomatic build123d and to give you a parametric
starting point.

## cad_agentic_workflow

`cad_agentic_workflow(description, max_attempts=3)`

Sampling loop: description → source → create → validate → error feedback → retry.
Returns `part`, `attempts`, `errors`. Requires a sampling-capable MCP host; on a
host without sampling it returns an honest failure with `recovery_options`.

## codecad_admin

| Op | Output |
|----|--------|
| `help` | tool surface, golden path, gotchas (plain text) |
| `status` | server name/version/python/transport, depot count, non-sensitive settings |
| `shutdown` | orderly exit — responds first, exits ~500 ms later |

## Prefab cards

| Tool | Card |
|------|------|
| `show_part_card(part_id)` | part id, version, volume, mass, watertight, STEP path |
| `show_depot_card(limit)` | searchable/paginated table of depot parts |

Registered with `app=True`. An unknown `part_id` renders a "not found" card
rather than raising.

## Workflow ordering

```
cad_library(primitives_help)      # learn the API
cad_library(templates)            # reuse a template if one fits
cad_part(create)                  # compile + store
cad_part(validate)                # watertight + volume
cad_export(step)                  # manufacturing output
cad_render(multi_angle)           # visual feedback
```

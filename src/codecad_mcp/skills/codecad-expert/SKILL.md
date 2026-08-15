# codecad-expert - Parametric CAD via build123d

Use this server for mechanical parts: code-as-CAD with build123d, STEP export,
validation, and a versioned depot.

## Tool surface

| Tool | Domain | Key operations |
|------|--------|----------------|
| `cad_part` | Part CRUD | create, edit, validate, list, get_source, delete |
| `cad_export` | Export | step, stl, 3mf, dxf, gltf, technical_drawing |
| `cad_render` | Preview | preview_png, multi_angle (trimesh fallback) |
| `cad_library` | Library | primitives_help (cheatsheet), standard_parts (8 generators) |
| `cad_agentic_workflow` | Agentic | description -> generate -> validate -> retry (max 3) |

## Workflow ordering

1. **Read the cheatsheet first**: `cad_library(operation="primitives_help")`
   returns docs/BUILD123D_PATTERNS.md - always load it before generating source.
2. **Generate source**: use `cad_library(operation="standard_parts")` for a
   parametric template, or write build123d directly. The source MUST bind the
   final object to `result`.
3. **Create**: `cad_part(operation="create", source=..., name=...)`. The runner
   executes in an isolated subprocess (import allowlist, 60s timeout).
4. **Validate**: watertight + volume > 0 are checked at create; re-run with
   `cad_part(operation="validate", part_id=...)`.
5. **Export**: STEP for manufacturing, STL with deflection params, DXF for
   kicad outlines, GLTF for blender/godot handoff.
6. **Preview**: `cad_render(operation="preview_png", part_id=...)` for the
   vision-refine loop.

## Notes

- Units: millimetres. Density default 1.0 g/cm3 (pass density= for mass).
- The subprocess is `python -I` with an AST import allowlist
  (build123d/math/numpy) and a jailed workdir - deepfang sandbox is roadmap.
- technical_drawing renders orthographic SVG; dimension annotations are NOT
  implemented (v0.1) and return error_type not_implemented honestly.
- The agentic workflow feeds compile errors back for up to 3 retries.

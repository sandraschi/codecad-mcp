# Changelog

All notable changes to codecad-mcp. Format follows Keep a Changelog; versions are
SemVer.

## [Unreleased] - 2026-12-22

### Fixed

- **Every part create, export and render hung over stdio on Windows.** The runner
  subprocess inherited the server's stdin pipe, and scipy's DLLs were loaded while
  the server was reading that pipe; both block for good. The runner now gets
  `stdin=DEVNULL` and stdio mode loads build123d and trimesh before serving (a few
  seconds more at startup). Covered by `tests/test_stdio_transport.py`.
- **DXF polyline arcs imported inverted.** build123d 0.11.1 `import_dxf` passed
  the vertex bulge to `SagittaArc` with the wrong sign (upstream build123d#1368),
  so every arc in an R12 POLYLINE bulged inward. Board outlines from EasyEDA
  (via boardcraft's `easyeda-format` DXF export) came in with dented corners; a
  square with a semicircular side imported at 391.81 mm2 instead of 898.51.
  build123d is now locked at 0.15.0, which imports them correctly; covered by
  `tests/test_dxf_import_arcs.py`.

### Changed

- `build123d>=0.15` (was `>=0.8`). build123d 0.15 needs Python 3.12, so
  `requires-python` is now `>=3.12` (ruff `py312`, pyright `3.12`).
- `technical_drawing` uses `drawing_view()` instead of `project_to_viewport()`,
  which build123d 0.15 deprecates (same output, no DeprecationWarning).

## [Unreleased] - 2026-09-16

### Fixed

- **Volume and mass were 1000x wrong.** `runner.py` read build123d's
  `result.volume` (mm³, because build123d works in millimetres) and stored it in a
  column named `volume_cm3`. Every volume in the depot, the webapp, and the docs
  was overstated by 1000x, and `mass_g` inherited the error. Values are now
  converted to cm³, `volume_mm3` is also reported, and the STEP round-trip
  acceptance test was corrected — it had been *passing because of the bug*, since
  it compared mm³ against the mislabelled cm³ field.
- **Two templates generated unrunnable source.** `base_plate` and
  `corner_bracket` emitted literal `{w * 0.06}` f-string braces, so the generated
  Python raised `NameError`. Both are rewritten and every template is now covered
  by a compile test.
- `bearing_608` was not a bearing (it looped `range(0)` and emitted a plain
  tube), and `hex_bolt_iso4017` / `hex_nut_iso4032` were 6-faceted cylinders
  described as ISO hardware. All removed — see below.

### Changed

- **`cad_library(operation="standard_parts")` is now `templates`,** cut from 8
  "standard part generators" to 3 working starter templates:
  `mounting_plate`, `corner_bracket`, `t_slot_profile`. The operation is renamed
  honestly (a parts catalogue it never was), each template declares what it
  teaches, and `standard_parts` is kept as a legacy alias so nothing breaks.
- **Commodity hardware is deliberately not modelled.** Bolts, nuts, washers and
  bearings should be downloaded as certified STEP from a supplier. Modelling them
  by hand produces a worse part than the free certified one, and it was the single
  most misleading thing this server advertised.
- README rewritten around what this actually is: an LLM-to-physical-object bridge
  (prose → STEP), plus explicit "What this is for" (generative geometry,
  parametric families, enclosure ↔ PCB with kicad-mcp) and "What this is not"
  (no GUI replacement, no parts catalogue, no assemblies, no dimensions).
- Docs, `glama.json`, `manifest.json`, `llms-full.txt` and the webapp updated to
  match; volumes documented as cm³ with density in g/cm³.

## [Unreleased] - 2026-09-15

### Fixed

- **`cad_export` 3MF, DXF, and technical_drawing were broken.** All three were
  advertised but returned errors:
  - build123d 0.11 has no `export_3mf` / `export_dxf` function, and the
    method-style fallbacks (`shape.export_3mf`) do not exist either. 3MF is now
    written directly as an OPC zip (`[Content_Types].xml` + `_rels/.rels` +
    `3D/3dmodel.model`); DXF now uses `section()` + `ExportDXF`.
  - `technical_drawing` passed `view_planes=` to `ExportSVG`, which takes no such
    argument. It now uses `Solid.project_to_viewport()` per view with layered
    `ExportSVG` output (visible/hidden edges) and returns one SVG per view.
- **`show_part_card` raised `TypeError`.** `Div` was called with a positional
  argument and `Row` with `label=`/`value=` fields it does not have. Both Prefab
  cards are rebuilt with real `prefab_ui` fields and the context-manager pattern;
  `show_depot_card` no longer silently renders empty rows.
- **`cad_agentic_workflow` raised `TypeError` on `ctx.sample(system=...)`.**
  The parameter is `system_prompt=`, and `messages` requires `SamplingMessage`
  objects, not dicts. The retry loop now runs.
- **Scratch-dir leak.** `parts/_pending/<id>/` was only removed when a part
  failed to compile, so every successful create/edit leaked a directory
  (156 accumulated). The caller now owns the scratch dir and removes it in a
  `finally`, success or failure.
- **`/api/mcp-call` returned a mangled string.** It returned
  `str(TextContent)` (`"type='text' text='{...}'"`) instead of JSON, so every
  webapp page reading `result` as an object silently failed — Create never
  showed its success banner, Parts could not show source, and Library/Render/
  Export could not read fields. The bridge now returns FastMCP's
  `structured_content` as a real JSON object, falling back to parsing the text
  block.
- **`GET /api/capabilities` reported `transport: "stdio"` while serving HTTP.**
  It read only the `MCP_PORT` env var. The endpoint is only reachable under
  uvicorn and the stdio transport is always compiled in, so it now reports
  `"dual"` and exposes `runtime.http_bind`.
- `depot.create_part()` could return `None`; it now raises if the row is not
  readable immediately after insert.
- `cad_part(operation="edit")` could subscript a `None` version record.
- `cad_library._load_cheatsheet()` tried two path candidates that resolved
  outside the repo; it now resolves `docs/BUILD123D_PATTERNS.md` from the repo
  root only.
- A blank env var (`LLM_MODEL=`) now falls back to the default instead of
  setting an empty model id.

### Added

- `codecad_admin(operation=help|status|shutdown)` — discoverable admin surface
  and graceful self-termination, plus `POST /api/shutdown`.
- `GET /api/capabilities` with the standard shape (tool_surface, features,
  inventory, runtime).
- `GET /api/llm/discover`, `/api/llm/models`, `/api/llm/onboarding`,
  `POST /api/llm/chat`, `POST /api/llm/chat/stream` (SSE) — full provider
  contract. `POST /api/chat` remains as a legacy alias.
- `GET /api/fleet/apps` — fleet registry parsed from
  `mcp-central-docs/operations/WEBAPP_PORTS.md`.
- `/api/logs` accepts `level` and `search` filters.
- `_error_response()` helper — request-handler exceptions now log a full
  traceback instead of being returned silently.
- Tool annotations on all eight tools, `app=True` on the Prefab cards, and real
  `## Return Format` / `## Examples` docstrings throughout.
- Tool `output_schema` coverage and a `help`/`status` entry point.
- Webapp: **Inbox** (depot activity feed) and **Apps Hub** (dynamic fleet
  discovery) pages; tabbed **Help** with a detailed build123d info card;
  skill-first **Chat** with personalities, example prompts, export, SSE
  streaming and a provider status dot; **Settings** provider cards with Test and
  a model dropdown; Logs filter/search/export; keyboard shortcuts
  (Ctrl+Scroll zoom, Ctrl+0 reset, Ctrl+L logs, Ctrl+H help, Ctrl+K search).
- Zustand LLM store now holds providers, detected ids, and GPU state; provider
  discovery runs on app mount. Selection persists to `llm_provider` / `llm_model`.
- MOCK-until-onboarded sample data on the Dashboard, clearly badged `MOCK` and
  cleared as soon as `/api/capabilities` responds.
- Tooling: Biome (config + `biome:ci` script), pyright, pytest-cov with a 55%
  floor, `.pre-commit-config.yaml` + `scripts/pre-commit-biome.ps1`,
  `.gitattributes` (LF), `renovate.json`, `.windsurfrules`, `.opencode/skills/`,
  `.agents/skills/`, `scripts/cua-webapp-test.py` + config, and
  `scripts/cua-webapp-config.json`.
- `just` recipes: `bootstrap`, `e2e`, `lint-web`, `fix-web`, `tsc`,
  `cua-webapp-test`, `certify` / `gates-green`; `lint` and `ci` now include
  pyright and the webapp gates.
- CI: pyright, typecheck, Biome and a frontend build step; `bun install
  --frozen-lockfile`.
- Tests: 49 (was 18) — every export format, both Prefab cards, the capabilities
  contract, the LLM provider layer, admin ops, log filtering, and fleet apps.
- Docs: rewritten README with a plain-English "what this is", `docs/TOOLS.md`
  implementation notes, `docs/CONFIGURATION.md` with the full endpoint table,
  `llms-full.txt` refreshed, `glama.json` tool list corrected to 8 tools.

### Changed

- `fleet-start.config.ps1` backend `Kind` corrected to the canonical
  `uvicorn-web-app`.
- Webapp body text raised to 15px/16px and low-contrast `-400`/`-500` shades
  brightened via `index.css` overrides.
- `.env.example` no longer ships a stale model id.

## [0.1.0] - 2026-08-15

### Added

- **Initial release (P2 gap-analysis build)** — `codecad-mcp` v0.1.0
  - `cad_part` (6 ops): create/edit/validate/list/get_source/delete with
    subprocess-isolated execution (`python -I`, AST import allowlist, jailed
    workdir, 60s timeout), version chain, watertight + volume checks
  - `cad_export` (6 ops): STEP (primary), STL (deflection params), 3MF, DXF,
    GLTF, technical_drawing (SVG orthographic; dimension annotations honest
    `not_implemented`)
  - `cad_render` (2 ops): preview_png, multi_angle (trimesh fallback, stated)
  - `cad_library` (2 ops): load-bearing `primitives_help` cheatsheet +
    8 parametric generators (ISO 4017 bolt, ISO 4032 nut, washers, 608
    bearings, T-slot, corner bracket, base plate)
  - `cad_agentic_workflow`: description → generate → validate → retry (max 3)
  - Depot: SQLite metadata + versioned part files (`parts/`, gitignored)
  - Webapp: Parts, Create, Export, Render, Library, Tools, Skills, Chat,
    Settings, Help, Logs
  - 18 pytest cases including STEP round-trip acceptance

# Development

## Stack

| Layer | Components |
|-------|------------|
| MCP server | FastMCP 3.4.4+, prefab-ui |
| Backend | FastAPI, uvicorn, pydantic-settings, httpx |
| CAD | build123d 0.11.1 (Apache-2.0), cadquery-ocp-novtk 7.9.3.1.1 → OCCT 7.9.3 |
| Mesh / imaging | trimesh 5.0.0 (MIT), Pillow, numpy |
| Webapp | React 18, Vite 5, TypeScript, TailwindCSS 3, Zustand 5, Lucide, Framer Motion, react-router, react-markdown |
| Webapp tooling | Biome 2.5, Playwright |

## Commands

```powershell
just bootstrap   # dev deps + pre-commit hook + web deps
just test        # pytest (49 cases incl. STEP round-trip + every export format)
just lint        # ruff check + format --check + pyright
just fmt         # ruff auto-fix + format
just ci          # lint + test + tsc + biome + webapp build
just serve       # start.ps1
just e2e         # Playwright
just cua-webapp-test   # browser walk against the dev stack
just mcpb-pack   # build the .mcpb bundle
```

## Layout

```
src/codecad_mcp/
  server.py             FastMCP + FastAPI, REST endpoints, lifespan
  runner.py             isolated subprocess: AST allowlist -> exec -> JSON meta
  depot.py              SQLite index + versioned part folders
  llm_providers.py      provider registry, discovery, chat/SSE proxy
  config.py             pydantic-settings (env / .env)
  tools/
    cad_part.py         create/edit/validate/list/get_source/delete
    cad_export.py       step | stl | 3mf | dxf | gltf | technical_drawing
    cad_render.py       preview_png | multi_angle
    cad_library.py      primitives_help | templates (+ standard_parts alias)
    cad_agentic_workflow.py
    admin.py            help | status | shutdown
    prefab_cards.py     show_part_card | show_depot_card
  skills/codecad-expert/SKILL.md
web_sota/               React webapp (see src/pages, src/components, src/store)
docs/                   ONBOARDING, CONFIGURATION, TOOLS, TROUBLESHOOTING,
                        DEVELOPMENT, BUILD123D_PATTERNS
parts/  exports/        runtime output (gitignored)
```

## Build123d API notes (verified, not from memory)

These bit us once — check here before "fixing" an export:

- **Exporters are functions**, not methods: `export_step`, `export_stl`,
  `export_gltf`, `export_brep`. There is **no** `export_3mf` and **no**
  `export_dxf` in 0.11.
- 3MF is written by this repo as a plain OPC zip. trimesh's 3MF writer needs
  `lxml` + `networkx`, which we deliberately avoid.
- DXF uses `section(shape, Plane.XY, height=mid_z)` then `ExportDXF().add_shape(...)`.
- Orthographic views use `Solid.project_to_viewport(origin, viewport_up=...)`
  which returns `(visible_edges, hidden_edges)`.
- `ExportSVG(unit=..., line_weight=...)` then `.add_layer(name, line_color=Color(...))`,
  `.add_shape(edges, layer=name)`, `.write(path)`. It takes **no** `view_planes`.
- Re-imported shapes must be wrapped in `Compound([...])` before export.

## FastMCP / prefab-ui notes

- `ctx.sample(messages=<SamplingMessage[]>, system_prompt=..., max_tokens=...)` —
  the parameter is `system_prompt`, and `messages` needs `SamplingMessage`
  objects from `mcp.types`, not dicts.
- Register tools via `mcp.tool(annotations=..., app=True, output_schema=...)(fn)`
  in `server.py`; `mcp.add_tool()` cannot set `app=True`.
- `prefab_ui` components are pydantic models built with the **context-manager**
  pattern (children are tracked through a ContextVar). `Row` has no
  `label`/`value` fields and `Div` takes no positional argument.
- Wrap `PrefabApp` as `ToolResult(content=<plain text>, structured_content=PrefabApp(view=view, title=...))`.

## Gates

Five gates, all enforced locally by `just ci` and in CI:

| Gate | Command |
|------|---------|
| Python style | `uv run ruff check src/ tests/` + `ruff format --check` |
| Python types | `uv run pyright src/` |
| Python behavior | `uv run pytest tests/ -q` (coverage floor 55%) |
| Web types | `bun run typecheck` in `web_sota/` |
| Web style | `bun run biome:ci` in `web_sota/` |

## Gotchas

1. **Never `exec` user source in-process.** Always the runner subprocess.
2. **`parts/_pending/` must be cleaned up.** `cad_part._run_source()` returns
   `(meta, out_dir)` and the caller removes `out_dir` in a `finally` — after the
   depot has copied the STEP out. Skipping this leaks a directory per compile.
3. **A blank env var is "unset".** `config.Settings` maps `LLM_MODEL=` back to the
   default so a copied `.env` cannot blank the model.
4. **Stale backend on `:11082`.** `start.ps1` launches uvicorn without
   `--reload`, so backend edits need a stack restart before they appear. If new
   endpoints 404, check the port holder before suspecting the code.
5. **The depot is gitignored and real.** Tests and probes create actual parts;
   a populated depot after a test run is expected, not a bug.
6. `web_sota/` uses **bun** (`bun.lock`), not npm. CI uses
   `bun install --frozen-lockfile`.

## Webapp structure

```
web_sota/src/
  App.tsx                 routes (14 pages) + mount-time LLM probe
  components/
    Layout.tsx            sidebar, health dot (exponential backoff), zoom, shortcuts
    Build123dCard.tsx     build123d provenance / usage / limits / community
  lib/
    api.ts                typed REST client + SSE streamChat
    ToolRunner.tsx        generic MCP tool runner widget
  store/llm.ts            Zustand: providers, detected, GPU, selection persistence
  pages/                  Dashboard, Parts, Create, Export, Render, Library, Tools,
                          Skills, Inbox, AppsHub, Chat, Settings, Help, Logs
```

## Onboarding requirement

This repo **requires onboarding** (a wrappee install plus an optional online
account), so it ships `docs/ONBOARDING.md`, an INSTALL link, the red under-hero
onboarding cue, and MOCK-badged sample data on the Dashboard that clears once
`/api/capabilities` answers. See `mcp-central-docs/standards/ONBOARDING_STANDARD.md`.

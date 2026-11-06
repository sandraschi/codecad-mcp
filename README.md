# codecad-mcp — Parametric CAD as Code

[![Python 3.11+](https://img.shields.io/badge/python-3.11%2B-blue)](https://www.python.org/)
[![FastMCP](https://img.shields.io/badge/FastMCP-3.4.4%2B-purple)](https://gofastmcp.com/)
[![Ruff](https://img.shields.io/badge/lint-ruff-orange)](https://docs.astral.sh/ruff/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](#license)

Parametric CAD as code - LLM-written build123d parts compiled, validated and exported as STEP.

**Version:** 0.1.0 · **Status:** Active · **Ports:** 11082 (backend) / 11083 (webapp)

> **First time here? Read [`docs/ONBOARDING.md`](docs/ONBOARDING.md).**

## What this is for

An LLM cannot drive SolidWorks — there is no API from a chat context and GUI
automation is brittle. But an LLM **can** write this:

```python
from build123d import *
result = Box(60, 40, 5) - Pos(20, 10, 0) * Cylinder(2, 10)
```

codecad-mcp compiles that in an isolated subprocess, checks the geometry is real
(watertight, positive volume), and exports a **STEP file** — the format a machine
shop or slicer accepts.

**It is an LLM-to-physical-object bridge.** Prose in, machinable geometry out.

Three workflows where that earns its place:

1. **Generative geometry.** `cad_agentic_workflow` takes "a 40 mm cube with 5 mm
   filleted edges and a 20 mm through-hole" and returns a validated part.
2. **Parametric families.** Not one bracket — 40 variants where hole spacing and
   thickness are variables. In a GUI that is 40 manual edits. In code it is a
   loop. This is the thing code-CAD genuinely beats a GUI at.
3. **Enclosure ↔ PCB.** A board outline from `kicad-mcp` exports as DXF and drives
   a matching enclosure here. This is the concrete cross-server integration.

## What this is not

- **Not a CAD GUI replacement.** No sketch canvas, no feature tree. You edit code.
- **Not a parts catalogue.** Bolts, nuts, washers and bearings are *not* modelled
  here — download a certified STEP from McMaster-Carr / TraceParts / GrabCAD.
  Modelling commodity hardware is a waste of everyone's time.
- **Not an assembly tool.** One part per depot entry in v0.1.
- **Not a drawing tool.** The technical-drawing export has no dimensions, so you
  cannot hand a print to a machinist.
- **Not a mesh editor.** Exact BREP solids via OCCT, not polygons.

> ⚠️ **Heavy dependency**: `build123d` pulls the OCP/OCCT wheel (~250 MB).

## Quick Start

```powershell
git clone https://github.com/sandraschi/codecad-mcp
cd codecad-mcp
copy .env.example .env
.\start.ps1        # backend :11082 + frontend :11083
```

See [INSTALL.md](INSTALL.md) for the naked-PC path and [docs/ONBOARDING.md](docs/ONBOARDING.md)
for what you need (and do not need) installed.

## Tools

Eight MCP tools. Six are portmanteaus that dispatch on an `operation` argument.

| Tool | Ops | What it does |
|------|-----|--------------|
| `cad_part` | 6 | create / edit / validate / list / get_source / delete — subprocess-isolated, version chain |
| `cad_export` | 6 | STEP · STL · 3MF · DXF · GLTF · SVG technical drawing |
| `cad_render` | 2 | preview_png · multi_angle (mesh projection, no GPU) |
| `cad_library` | 2 | primitives_help (cheatsheet) · templates (3 starter templates) |
| `cad_agentic_workflow` | 1 | description → generate → validate → retry (max 3) |
| `codecad_admin` | 3 | help · status · shutdown |
| `show_part_card` | 1 | Prefab card: part mass properties |
| `show_depot_card` | 1 | Prefab card: depot table |

`cad_library(operation="templates")` returns three working, parameterised starting
points — `mounting_plate`, `corner_bracket`, `t_slot_profile`. They double as
few-shot examples of idiomatic build123d. They are starting points, not a
catalogue.

Full reference: [docs/TOOLS.md](docs/TOOLS.md) · Cheatsheet: [docs/BUILD123D_PATTERNS.md](docs/BUILD123D_PATTERNS.md) · Skill: `skill://codecad-expert`

## The depot

Your parts, on disk. Each created part becomes one folder holding its versioned
Python source and its exported STEP, plus a row in a small SQLite index:

```
parts/
  codecad.db          SQLite index: id, name, version, paths, volume_cm3, mass_g
  3f9a1c2b7e01/       one folder per part
    v1.py             the source you sent
    v1.step           the BREP export
  _pending/           scratch dirs during compilation (transient)
```

`cad_part(operation="edit")` adds v2, v3, … and keeps the old versions. The depot
is gitignored — it is your local work product, not source code, so deleting
`parts/` only loses your parts.

Volumes are reported in **cm³** and mass in **g** (density defaults to 1.0 g/cm³,
so pass `density=2.7` for aluminium).

## Architecture

```
MCP client / browser
   |  stdio  or  HTTP /mcp
FastMCP 3.4.4  +  FastAPI :11082
   |  subprocess: python -I -m codecad_mcp.runner
Runner  ->  build123d 0.11.1  ->  OCCT 7.9.3
   |  STEP / STL / 3MF / DXF / GLTF / SVG
Depot:  parts/<id>/vN.py + vN.step  +  parts/codecad.db
```

Part source never runs in the server process. It executes in a jailed subprocess
with an AST import allowlist (build123d / math / numpy) and a 60s budget.

## Stack

| Layer | Components |
|-------|------------|
| MCP server | FastMCP 3.4.4, prefab-ui |
| Backend | FastAPI, uvicorn, pydantic-settings, httpx |
| CAD | build123d 0.11.1 (Apache-2.0), cadquery-ocp-novtk 7.9.3.1.1 → OCCT 7.9.3 |
| Mesh / imaging | trimesh 5.0.0 (MIT), Pillow, numpy |
| Webapp | React 18, Vite 5, TypeScript, TailwindCSS 3, Zustand 5, Lucide, Framer Motion, react-router, react-markdown |
| Webapp tooling | Biome 2.5, Playwright |

## LLM providers

Local-first and optional. Only **Chat** and `cad_agentic_workflow` need a model —
everything else works without one.

| Provider | Endpoint | When |
|----------|----------|------|
| Ollama | `127.0.0.1:11434` | default, probed on demand |
| LM Studio | `127.0.0.1:1234` | probed on demand |
| vLLM | `127.0.0.1:8000` | probed on demand |
| OpenAI | `api.openai.com` | only if `OPENAI_API_KEY` is set |
| Anthropic | `api.anthropic.com` | only if `ANTHROPIC_API_KEY` is set |

All chat traffic goes through the backend proxy — API keys never reach the
browser. No telemetry, no analytics.

## Environment

See [`.env.example`](.env.example): `CODECAD_BACKEND_PORT`/`CODECAD_FRONTEND_PORT`,
`CODECAD_EXEC_TIMEOUT_SECONDS` (60), `CODECAD_PARTS_DIR`/`CODECAD_EXPORTS_DIR`,
`LLM_PROVIDER`/`LLM_BASE_URL`/`LLM_MODEL`.

## MCP client registration

```json
{
  "mcpServers": {
    "codecad": {
      "command": "uv",
      "args": ["run", "python", "-m", "codecad_mcp"],
      "cwd": "D:\\Dev\\repos\\codecad-mcp"
    }
  }
}
```

## Development

```powershell
just bootstrap   # dev deps + git pre-commit hook + web deps
just test        # pytest (54 cases incl. STEP round-trip + every export format)
just lint        # ruff + pyright
just ci          # lint + test + tsc + biome + webapp build
just serve       # start.ps1
```

## Documentation

| Doc | Contents |
|-----|----------|
| [docs/ONBOARDING.md](docs/ONBOARDING.md) | What you need installed, first-run sanity check |
| [docs/CONFIGURATION.md](docs/CONFIGURATION.md) | Every env var, ports, MCP registration |
| [docs/TOOLS.md](docs/TOOLS.md) | Tool-by-tool operation reference |
| [docs/BUILD123D_PATTERNS.md](docs/BUILD123D_PATTERNS.md) | The load-bearing build123d cheatsheet |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Symptom → cause → fix |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Repo layout, dev loop, gotchas |
| [CHANGELOG.md](CHANGELOG.md) | Release history |
| [llms-full.txt](llms-full.txt) | Full LLM corpus (tools, endpoints, config) |

## Roadmap

- Deepfang sandbox hardening for part execution (subprocess isolation is
  sufficient for v0.1 — noted in code)
- OCP offscreen rendering (replaces the mesh-projection fallback)
- Dimension annotation on technical drawings
- Multi-part assemblies (blocked on build123d assembly maturity)
- STEP re-import → parametric reconstruction (import is static in v0.1)

## Links

- Brief: `mcp-central-docs/architecture/FLEET_GAP_ANALYSIS_2026-07.md` §4 (P2)
- Consumers: kicad-mcp (DXF board outlines → enclosure), blender-mcp (GLTF visualization)
- Upstream: [build123d](https://github.com/gumyr/build123d) · [OpenCascade](https://dev.opencascade.org/)

## License

MIT (this server). build123d is Apache-2.0; OCCT is LGPL-2.1 with an exception.

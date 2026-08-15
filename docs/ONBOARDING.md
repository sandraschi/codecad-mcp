# Onboarding — codecad-mcp

## What this server is for

Parametric mechanical CAD where **parts are Python source** (build123d). The
LLM writes and edits parts, the server compiles them in an isolated subprocess,
validates watertightness and volume, and exports STEP for manufacturing.

## What you need

| Requirement | Needed? | Notes |
|-------------|---------|-------|
| Python 3.11+ | ✅ | Installed by uv |
| Node.js / Bun | ✅ (webapp) | Installed by start.ps1 via winget |
| Local LLM (Ollama) | Optional | Only for Chat + cad_agentic_workflow |
| CAD software | ❌ | build123d is headless — no GUI host required |

## First run

```powershell
cd D:\Dev\repos\codecad-mcp
copy .env.example .env
.\start.ps1
```

First `uv sync` downloads the **OCP/OCCT wheel (~250 MB)** — expected.

## Sanity check

1. Dashboard shows Tools ≥ 6 and a green backend dot.
2. Parts page: create a box — paste `from build123d import *\nresult = Box(40, 20, 5)`
   → expect watertight: true, volume 4000 cm3.
3. Export it to STEP and STL.
4. Render a preview PNG.

## Common pitfalls

- **Source must bind `result`** — otherwise create fails with a clear error.
- **Imports are allowlisted** (build123d/math/numpy only) — `import os` is rejected.
- **60s timeout** — very complex parts (200+ primitives) may time out; simplify.
- The watertight flag uses OCCT `is_manifold`; STL export tolerance defaults
  0.1 mm / 0.5 degrees.

## Uninstall

No service installed; delete the folder, `.env`, and the `parts/` depot.

# Onboarding — codecad-mcp

## What this server is for

Parametric mechanical CAD where **parts are Python source** (build123d). You (or
an LLM) write a short script, the server compiles it in an isolated subprocess,
validates the geometry, and exports **STEP** for manufacturing.

```python
from build123d import *
result = Box(60, 40, 5) - Pos(20, 10, 0) * Cylinder(2, 10)
```

That is the whole product. The webapp is a UI for writing, validating,
previewing, and exporting those parts.

## What you need

| Requirement | Needed? | Notes |
|-------------|---------|-------|
| Python 3.12+ | Yes | Installed automatically by `uv` |
| Disk space | Yes | The OCP/OCCT wheel is ~250 MB — first `uv sync` is slow |
| Node.js / Bun | Yes (webapp) | Installed by `start.bat` via winget |
| CAD software | **No** | build123d is headless. No SolidWorks/Fusion/FreeCAD required |
| Account / credit card | **No** | Nothing to sign up for |
| Local LLM (Ollama) | **Optional** | Only Chat and `cad_agentic_workflow` need it |

**Everything except Chat works with no model installed.** If you skip Ollama you
still get create, validate, export, render, and the starter templates.

## First run

```powershell
cd D:\Dev\repos\codecad-mcp
copy .env.example .env
.\start.ps1
```

On a machine with nothing installed, double-click **`start.bat`** instead — it
installs `uv`, Node.js, and Bun via winget first, then starts the stack.

Backend binds `:11082`, the Vite UI binds `:11083`, and your browser opens
automatically.

## Optional: a local LLM

Only needed for Chat and `cad_agentic_workflow`.

```powershell
winget install Ollama.Ollama
ollama pull qwen2.5-coder:7b     # or any model you like
```

Then set `LLM_MODEL` in `.env` to that model name (`ollama list` shows what you
have). The Settings page probes Ollama (`:11434`), LM Studio (`:1234`), and vLLM
(`:8000`) automatically and shows a green dot per detected engine.

Cloud providers (OpenAI, Anthropic) are listed but never called unless you export
the matching API key. Keys stay server-side and never reach the browser.

## Sanity check

After `start.ps1`, open the webapp and confirm:

1. The sidebar backend dot is **green** ("Connected").
2. The Dashboard shows **real** numbers — any `MOCK` badges have cleared.
3. The Dashboard "CAD tools available" KPI reads **8**.
4. **Library → Templates** lists 3 starter templates.
5. **Create** with the default box source returns a part with `watertight: true`.

If the `MOCK` badges are still showing, the backend is not answering on `:11082`.
Check the Logs page, or `Get-NetTCPConnection -LocalPort 11082`.

## First part, end to end

1. **Library → Cheatsheet** — skim `primitives_help`. This is the API the server
   expects you to use.
2. **Create** — paste this and press Create:

   ```python
   from build123d import *
   base = Box(60, 40, 5)
   holes = [Pos(x, y, 0) * Cylinder(2, 20) for x in (-20, 20) for y in (-12, 12)]
   result = base - holes
   ```

3. Read the result: `volume_cm3`, `watertight: true`, `mass_g`.
4. **Parts** — your part is listed. Click *Source* to see it stored, *Delete* to
   remove it.
5. **Export → STEP** — that file is the manufacturable output.
6. **Render → Multi-angle** — a flat silhouette preview.

## Pitfalls

| Pitfall | What happens | Fix |
|---------|--------------|-----|
| Forgetting `result` | `No 'result' defined` | Bind your finished object to `result` |
| Importing `os` / `json` | `Import not allowed` | Only build123d / math / numpy |
| A very complex part | `TimeoutError` after 60s | Simplify; fewer booleans |
| Overlapping solids | `watertight: false` | Use boolean subtraction instead |
| Fillet radius too large | Compile error from OCCT | Reduce the radius or reorder operations |
| DXF export on a curved part | No planar XY section | Export STEP or STL instead |
| Confusing depot contents | Tests create real parts | The depot is gitignored; delete `parts/` to reset |
| First `uv sync` seems stuck | Downloading ~250 MB of OCCT | Wait; it is a one-time cost |

## Where things live

| Path | What |
|------|------|
| `parts/` | Your parts: versioned source + STEP + SQLite index (gitignored) |
| `exports/` | Export output files (gitignored) |
| `docs/BUILD123D_PATTERNS.md` | The build123d cheatsheet |
| `.env` | Your local config (gitignored; copy from `.env.example`) |

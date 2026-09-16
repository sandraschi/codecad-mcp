"""Runner: executes user build123d source in a dedicated isolated subprocess.

Invoked as `python -I -m codecad_mcp.runner <source.py> <out_dir>` by
cad_part.create. Protocol:

- AST-validates every import against the allowlist BEFORE exec.
- Executes the source in a namespace preloaded with build123d/math/numpy.
- Requires the source to bind a build123d object to the name `result`.
- Computes volume, watertightness (trimesh on the exported STL), bounding box,
  and mass properties given density (default 1.0 g/cm3).
- Exports STEP into out_dir.
- Prints a single JSON metadata line to stdout; exit 0 on success.
"""

from __future__ import annotations

import ast
import json
import sys
import tempfile
import traceback
from pathlib import Path

ALLOWED_IMPORTS = {"build123d", "math", "numpy", "math.*", "numpy.*"}

SUCCESS_SNIPPET = "import build123d, math, numpy\n# --- user source below ---\n"


def _check_imports(source: str) -> list[str]:
    """Return list of forbidden imports (empty = OK)."""
    forbidden: list[str] = []
    tree = ast.parse(source)
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root not in ALLOWED_IMPORTS:
                    forbidden.append(alias.name)
        elif isinstance(node, ast.ImportFrom):
            root = (node.module or "").split(".")[0]
            if root not in ALLOWED_IMPORTS and node.level == 0:
                forbidden.append(node.module or "(relative)")
    return forbidden


def main() -> int:
    source_path = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)

    source = source_path.read_text(encoding="utf-8")

    # 1. Import allowlist gate
    forbidden = _check_imports(source)
    if forbidden:
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": f"Import not allowed: {', '.join(forbidden)}",
                    "allowed": sorted(ALLOWED_IMPORTS),
                }
            )
        )
        return 1

    # 2. Execute in a clean namespace
    ns: dict = {}
    try:
        exec(compile(source, str(source_path), "exec"), ns)
    except Exception:
        print(json.dumps({"ok": False, "error": traceback.format_exc(limit=8)}))
        return 1

    # 3. Require `result`
    result = ns.get("result")
    if result is None:
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": "No `result` defined. Bind your build123d object to the name `result` "
                    "(e.g. result = Box(10, 10, 10)).",
                }
            )
        )
        return 1

    # 4. Metadata
    try:
        # build123d works in millimetres, so `result.volume` is mm^3.
        # Convert to cm^3 before naming it volume_cm3 - otherwise every volume
        # and mass in the depot is 1000x wrong.
        volume_mm3 = float(getattr(result, "volume", 0.0))
        volume_cm3 = volume_mm3 / 1000.0
        bbox = getattr(result, "bounding_box", None)
        if callable(bbox):
            try:
                bbox = bbox()
            except TypeError:
                bbox = None
        bbox_dict: dict = {"min": None, "max": None, "size": None}
        if bbox is not None:

            def _point(name: str):
                try:
                    return list(getattr(bbox, name)())
                except TypeError:
                    return list(getattr(bbox, name))

            bbox_dict = {
                "min": _point("min"),
                "max": _point("max"),
                "size": _point("size"),
            }

        # Watertight: OCCT is_manifold (primary) with trimesh STL as fallback
        watertight = bool(getattr(result, "is_manifold", False))
        if not watertight:
            with tempfile.TemporaryDirectory() as td:
                tmp_stl = Path(td) / "check.stl"
                try:
                    from build123d import Compound, export_stl

                    comp = result if isinstance(result, Compound) else Compound([result])
                    export_stl(comp, str(tmp_stl), tolerance=0.01, angular_tolerance=0.5)
                    import trimesh

                    mesh = trimesh.load(str(tmp_stl))
                    watertight = bool(getattr(mesh, "is_watertight", False))
                except Exception:
                    watertight = False

        # Mass properties given density (g/cm3, default 1.0)
        density = float(ns.get("density", 1.0))
        mass = volume_cm3 * density if volume_cm3 > 0 else 0.0

        # STEP export (function API in build123d 0.11+; wrap in Compound for
        # reliable export of both direct and re-imported shapes)
        step_path = out_dir / "part.step"
        from build123d import Compound, export_step

        if not isinstance(result, Compound):
            result = Compound([result])
        export_step(result, str(step_path))

        meta = {
            "ok": True,
            "volume_cm3": round(volume_cm3, 6),
            "volume_mm3": round(volume_mm3, 6),
            "watertight": watertight,
            "bounding_box": bbox_dict,
            "mass_g": round(mass, 6),
            "density_g_cm3": density,
            "step": str(step_path),
            "type": type(result).__name__,
        }
        print(json.dumps(meta))
        return 0
    except Exception:
        print(json.dumps({"ok": False, "error": traceback.format_exc(limit=8)}))
        return 1


if __name__ == "__main__":
    sys.exit(main())

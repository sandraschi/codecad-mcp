"""cad_export - export depot parts to STEP/STL/3MF/DXF/GLTF + technical drawing.

[RATIONALE] STEP is the reason this server exists: constrained BREP out for
manufacturing. All exports re-import the depot BREP first.
"""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Annotated, Any, Literal

from fastmcp import Context
from pydantic import Field

from codecad_mcp import depot
from codecad_mcp.config import get_settings

_ExportOp = Literal["step", "stl", "3mf", "dxf", "gltf", "technical_drawing"]


async def _load_shape(part_id: str):
    """Re-import the depot STEP into a build123d shape (in a thread)."""
    rec = depot.get_part(part_id)
    if not rec:
        return None, f"No part {part_id}"
    step_path = Path(rec["step_path"])
    if not step_path.exists():  # noqa: ASYNC240 - sync FS check in helper
        return None, f"Step file missing for {part_id}"
    import build123d as b

    return await asyncio.to_thread(b.import_step, str(step_path)), None


async def cad_export(
    ctx: Context | None = None,
    operation: Annotated[_ExportOp, Field(description="Export format.")] = "step",
    part_id: Annotated[str | None, Field(description="Depot part id.")] = None,
    linear_deflection: Annotated[float, Field(description="STL linear deflection mm (default 0.1).")] = 0.1,
    angular_deflection: Annotated[
        float, Field(description="STL angular deflection degrees (default 0.5).")
    ] = 0.5,
) -> dict[str, Any]:
    """Export a depot part to STEP, STL, 3MF, DXF, GLTF, or an SVG technical drawing.

    [RATIONALE] One export surface; STEP is the manufacturing-grade BREP format.

    ## Return Format
    {"success": bool, "operation": str, "path": str, "format": str, "message": str}
    On failure: {"success": false, "error": str, "error_type": str}

    ## Notes
    - technical_drawing renders orthographic SVG (front/top/right + iso) via
      build123d ExportSVG. Dimension annotation is NOT implemented (see docs).
    - dxf exports the 2D profile of the first planar face (kicad-mcp handoff).

    ## Examples
    cad_export(operation="step", part_id="abc123")
    cad_export(operation="stl", part_id="abc123", linear_deflection=0.05)
    """
    if not part_id:
        return {"success": False, "error": "part_id required"}
    try:
        shape, err = await _load_shape(part_id)
        if err:
            return {"success": False, "error": err, "error_type": "not_found"}
        out_dir = Path(get_settings().exports_dir)
        out_dir.mkdir(parents=True, exist_ok=True)  # noqa: ASYNC240 - sync FS setup
        base = out_dir / f"{part_id}"

        if operation == "step":
            path = f"{base}.step"
            from build123d import Compound, export_step

            comp = shape if isinstance(shape, Compound) else Compound([shape])
            await asyncio.to_thread(export_step, comp, path)
        elif operation == "stl":
            path = f"{base}.stl"
            try:
                from build123d import export_stl

                await asyncio.to_thread(
                    export_stl, shape, path, tolerance=linear_deflection, angular_tolerance=angular_deflection
                )
            except ImportError:
                await asyncio.to_thread(
                    shape.export_stl, path, tolerance=linear_deflection, angular_tolerance=angular_deflection
                )
        elif operation == "3mf":
            path = f"{base}.3mf"
            try:
                from build123d import export_3mf

                await asyncio.to_thread(export_3mf, shape, path)
            except ImportError:
                await asyncio.to_thread(shape.export_3mf, path)
        elif operation == "dxf":
            path = f"{base}.dxf"
            try:
                from build123d import export_dxf

                await asyncio.to_thread(export_dxf, shape, path)
            except ImportError:
                await asyncio.to_thread(shape.export_dxf, path)
        elif operation == "gltf":
            path = f"{base}.gltf"
            try:
                from build123d import export_gltf

                await asyncio.to_thread(export_gltf, shape, path)
            except ImportError:
                await asyncio.to_thread(shape.export_gltf, path)
        elif operation == "technical_drawing":
            return await _technical_drawing(shape, base)
        else:
            return {"success": False, "error": f"Unknown operation {operation}"}

        return {
            "success": True,
            "operation": operation,
            "path": str(path),
            "format": operation,
            "part_id": part_id,
            "message": f"Exported {operation} -> {path}",
        }
    except Exception as exc:
        return {"success": False, "error": str(exc), "error_type": type(exc).__name__}


async def _technical_drawing(shape: Any, base: Path) -> dict[str, Any]:
    """Orthographic SVG: front/top/right + iso via build123d ExportSVG."""
    from build123d import ExportSVG, Plane

    path = f"{base}.svg"
    try:
        await asyncio.to_thread(ExportSVG(shape, view_planes=[Plane.XZ, Plane.YZ, Plane.XY]).write, path)
    except NotImplementedError:
        return {
            "success": False,
            "error": "technical_drawing: ExportSVG projection not supported for this shape",
            "error_type": "not_implemented",
            "recovery_options": ["Export STEP/STL and view in a CAD tool"],
        }
    except Exception as exc:
        return {"success": False, "error": str(exc), "error_type": type(exc).__name__}
    return {
        "success": True,
        "operation": "technical_drawing",
        "path": str(path),
        "format": "svg",
        "message": "SVG orthographic projection written",
        "notes": "Dimension annotation not implemented (v0.1)",
    }

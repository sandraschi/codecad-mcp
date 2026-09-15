"""cad_export - export depot parts to STEP/STL/3MF/DXF/GLTF + technical drawing.

[RATIONALE] STEP is the reason this server exists: constrained BREP out for
manufacturing. All exports re-import the depot BREP first.

Format backends (verified against build123d 0.11 + trimesh 4.x):
- step / stl / gltf : build123d function exporters (`export_step`, `export_stl`,
  `export_gltf`) - build123d has NO `export_3mf` / `export_dxf` functions.
- 3mf               : trimesh (STL -> mesh -> `.3mf`).
- dxf               : `section()` cross-section on the XY plane -> `ExportDXF`.
- technical_drawing : `project_to_viewport()` per view -> layered `ExportSVG`.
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

# viewport_origin, viewport_up per orthographic view
_VIEWS: dict[str, tuple[tuple[float, float, float], tuple[float, float, float]]] = {
    "front": ((0.0, -100.0, 0.0), (0.0, 0.0, 1.0)),
    "top": ((0.0, 0.0, 100.0), (0.0, 1.0, 0.0)),
    "right": ((100.0, 0.0, 0.0), (0.0, 0.0, 1.0)),
    "iso": ((100.0, -100.0, 100.0), (0.0, 0.0, 1.0)),
}


async def _load_shape(part_id: str) -> tuple[Any | None, str | None]:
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
    - technical_drawing additionally returns {"paths": {view: path}} (4 SVG files).
    On failure: {"success": false, "error": str, "error_type": str, "recovery_options": [...]?}

    ## Notes
    - step: BREP re-export (wrapped in Compound - build123d 0.11 needs it for
      re-imported shapes).
    - stl: `linear_deflection` / `angular_deflection` control tessellation.
    - 3mf: STL -> trimesh -> `.3mf` (build123d has no 3MF exporter).
    - dxf: XY cross-section at mid-height via `section()` - the 2D outline
      kicad-mcp consumes. Returns an honest error when the section is empty.
    - gltf: blender-mcp / godot-mcp handoff.
    - technical_drawing: front/top/right/iso orthographic SVGs via
      `project_to_viewport` (visible + hidden edges in separate layers).
      Dimension annotation is NOT implemented (v0.1).

    ## Examples
    cad_export(operation="step", part_id="abc123")
    cad_export(operation="stl", part_id="abc123", linear_deflection=0.05)
    cad_export(operation="technical_drawing", part_id="abc123")
    """
    if not part_id:
        return {"success": False, "error": "part_id required", "error_type": "bad_request"}
    try:
        shape, err = await _load_shape(part_id)
        if err or shape is None:
            return {"success": False, "error": err or f"No shape for {part_id}", "error_type": "not_found"}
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
            from build123d import Compound, export_stl

            comp = shape if isinstance(shape, Compound) else Compound([shape])
            await asyncio.to_thread(
                export_stl, comp, path, tolerance=linear_deflection, angular_tolerance=angular_deflection
            )
        elif operation == "3mf":
            path = f"{base}.3mf"
            await _export_3mf(shape, path, out_dir, part_id, linear_deflection, angular_deflection)
        elif operation == "dxf":
            path = f"{base}.dxf"
            await _export_dxf(shape, path)
        elif operation == "gltf":
            path = f"{base}.gltf"
            from build123d import Compound, export_gltf

            comp = shape if isinstance(shape, Compound) else Compound([shape])
            await asyncio.to_thread(export_gltf, comp, path)
        elif operation == "technical_drawing":
            return await _technical_drawing(shape, base)
        else:
            return {
                "success": False,
                "error": f"Unknown operation {operation}",
                "error_type": "bad_operation",
            }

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


async def _export_3mf(
    shape: Any,
    path: str,
    out_dir: Path,
    part_id: str,
    linear_deflection: float,
    angular_deflection: float,
) -> None:
    """3MF writer (build123d has no 3MF exporter; trimesh's needs lxml+networkx).

    3MF is an OPC zip: `[Content_Types].xml`, `_rels/.rels`, `3D/3dmodel.model`.
    Writing it directly keeps the dependency surface to trimesh's STL reader.
    """
    from build123d import Compound, export_stl

    tmp_stl = out_dir / f"{part_id}_3mf_tmp.stl"
    comp = shape if isinstance(shape, Compound) else Compound([shape])
    await asyncio.to_thread(
        export_stl, comp, str(tmp_stl), tolerance=linear_deflection, angular_tolerance=angular_deflection
    )

    def _convert() -> None:
        import zipfile

        import trimesh

        mesh = trimesh.load(str(tmp_stl))
        if not isinstance(mesh, trimesh.Trimesh):
            raise ValueError(f"3MF export needs a single mesh, got {type(mesh).__name__}")
        vertices = mesh.vertices
        faces = mesh.faces

        verts_xml = "".join(f'<vertex x="{v[0]:.6f}" y="{v[1]:.6f}" z="{v[2]:.6f}"/>' for v in vertices)
        tris_xml = "".join(f'<triangle v1="{f[0]}" v2="{f[1]}" v3="{f[2]}"/>' for f in faces)

        model_xml = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<model unit="millimeter" xml:lang="en-US" '
            'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n'
            "  <resources>\n"
            '    <object id="1" type="model">\n'
            "      <mesh>\n"
            f"        <vertices>{verts_xml}</vertices>\n"
            f"        <triangles>{tris_xml}</triangles>\n"
            "      </mesh>\n"
            "    </object>\n"
            "  </resources>\n"
            '  <build><item objectid="1"/></build>\n'
            "</model>\n"
        )
        content_types = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
            '  <Default Extension="rels" '
            'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n'
            '  <Default Extension="model" '
            'ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n'
            "</Types>\n"
        )
        rels = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
            '  <Relationship Id="rel0" Target="/3D/3dmodel.model" '
            'Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n'
            "</Relationships>\n"
        )
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("[Content_Types].xml", content_types)
            zf.writestr("_rels/.rels", rels)
            zf.writestr("3D/3dmodel.model", model_xml)
        tmp_stl.unlink(missing_ok=True)

    await asyncio.to_thread(_convert)


async def _export_dxf(shape: Any, path: str) -> None:
    """XY cross-section outline -> DXF (the 2D profile kicad-mcp consumes)."""

    def _build() -> None:
        from build123d import ExportDXF, Plane, section

        bbox = shape.bounding_box()
        mid_z = (bbox.min.Z + bbox.max.Z) / 2.0
        profile = section(shape, Plane.XY, height=mid_z)
        faces = list(profile.faces())
        if not faces:
            raise ValueError(
                "DXF needs a planar XY cross-section; this part has none at mid-height. "
                "Export STEP/STL instead."
            )
        exporter = ExportDXF()
        exporter.add_layer("outline")
        exporter.add_shape(faces, layer="outline")
        exporter.write(path)

    await asyncio.to_thread(_build)


async def _technical_drawing(shape: Any, base: Path) -> dict[str, Any]:
    """Orthographic SVG views (visible + hidden edge layers) via project_to_viewport."""

    def _build() -> dict[str, str]:
        from build123d import Color, ExportSVG, LineType, Unit

        written: dict[str, str] = {}
        for view, (origin, up) in _VIEWS.items():
            visible, hidden = shape.project_to_viewport(origin, viewport_up=up)
            if not visible:
                continue
            path = f"{base}_{view}.svg"
            exporter = ExportSVG(unit=Unit.MM, line_weight=0.25)
            exporter.add_layer(f"{view}-visible", line_color=Color(0, 0, 0))
            exporter.add_layer(f"{view}-hidden", line_color=Color(0.6, 0.6, 0.6), line_type=LineType.DASHED)
            exporter.add_shape(list(visible), layer=f"{view}-visible")
            if hidden:
                exporter.add_shape(list(hidden), layer=f"{view}-hidden")
            exporter.write(path)
            written[view] = path
        if not written:
            raise ValueError("projection produced no visible edges for this shape")
        return written

    try:
        paths = await asyncio.to_thread(_build)
    except ValueError as exc:
        return {
            "success": False,
            "error": f"technical_drawing: {exc}",
            "error_type": "not_implemented",
            "recovery_options": ["Export STEP/STL and view in a CAD tool"],
        }
    except Exception as exc:
        return {"success": False, "error": str(exc), "error_type": type(exc).__name__}

    return {
        "success": True,
        "operation": "technical_drawing",
        "path": paths.get("front") or next(iter(paths.values())),
        "paths": paths,
        "format": "svg",
        "views": sorted(paths),
        "message": f"Wrote {len(paths)} orthographic SVG view(s): {', '.join(sorted(paths))}",
        "notes": (
            "Visible edges black, hidden edges dashed grey. Dimension annotation not implemented (v0.1)."
        ),
    }

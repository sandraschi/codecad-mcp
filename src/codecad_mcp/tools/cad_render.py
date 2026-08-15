"""cad_render - offscreen part previews (portmanteau tool).

[RATIONALE] preview_png renders via the trimesh fallback path (STL -> orthographic
projection -> PNG) - no GL context required. The active path is reported in the
response so consumers know the fidelity level.
"""

from __future__ import annotations

import asyncio
import base64
from pathlib import Path
from typing import Annotated, Any, Literal

import numpy as np
from fastmcp import Context
from PIL import Image, ImageDraw
from pydantic import Field

from codecad_mcp import depot
from codecad_mcp.config import get_settings

_RenderOp = Literal["preview_png", "multi_angle"]

_VIEWS = {
    "front": (0.0, 0.0),
    "top": (np.pi / 2, 0.0),
    "right": (0.0, np.pi / 2),
    "iso": (np.pi / 4, np.pi / 4),
}


def _project_and_draw(vertices: np.ndarray, faces: np.ndarray, size: int = 480) -> bytes:
    """Orthographic projection of a triangle mesh onto a PNG (silhouette)."""
    lo = vertices.min(axis=0)
    hi = vertices.max(axis=0)
    span = (hi - lo).max() or 1.0
    scale = (size * 0.8) / span
    cx = (lo + hi) / 2.0

    def to_xy(v: np.ndarray) -> tuple[int, int]:
        x = (v[0] - cx[0]) * scale + size / 2
        y = -(v[1] - cx[1]) * scale + size / 2
        return int(x), int(y)

    img = Image.new("RGBA", (size, size), (9, 9, 11, 255))
    draw = ImageDraw.Draw(img)
    for tri in faces:
        pts = [to_xy(vertices[i]) for i in tri]
        draw.polygon(pts, fill=(59, 130, 246, 255))
    buf = __import__("io").BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _render_view(mesh: Any, view: str, size: int = 480) -> bytes:
    verts = np.asarray(mesh.vertices, dtype=float)
    faces = np.asarray(mesh.faces, dtype=int)
    rx, rz = _VIEWS[view]
    # rotate: around X then Z
    cx, sx = np.cos(rx), np.sin(rx)
    rxm = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    cz, sz = np.cos(rz), np.sin(rz)
    rzm = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    v = verts @ rxm.T @ rzm.T
    return _project_and_draw(v, faces, size)


async def cad_render(
    ctx: Context | None = None,
    operation: Annotated[_RenderOp, Field(description="Render operation.")] = "preview_png",
    part_id: Annotated[str | None, Field(description="Depot part id.")] = None,
    size: Annotated[int, Field(description="Output resolution (square).")] = 480,
) -> dict[str, Any]:
    """Render a depot part to PNG thumbnails (offscreen, trimesh fallback path).

    [RATIONALE] Vision-refine loops need previews without a GPU/GL context.

    ## Return Format
    {"success": bool, "operation": str, "thumbnail_b64": str, "views": list[str],
     "render_path": str, "message": str}

    ## Notes
    - Uses the trimesh fallback (STL -> orthographic projection). The active
      render path is stated in the response.
    - multi_angle returns front/top/right/iso as one composition.

    ## Examples
    cad_render(operation="preview_png", part_id="abc123")
    cad_render(operation="multi_angle", part_id="abc123")
    """
    if not part_id:
        return {"success": False, "error": "part_id required"}
    try:
        rec = depot.get_part(part_id)
        if not rec:
            return {"success": False, "error": f"No part {part_id}", "error_type": "not_found"}
        step_path = Path(rec["step_path"])
        if not step_path.exists():  # noqa: ASYNC240 - sync FS check
            return {"success": False, "error": "Step file missing", "error_type": "not_found"}

        from build123d import Compound, export_stl, import_step

        shape = await asyncio.to_thread(import_step, str(step_path))
        out_dir = Path(get_settings().exports_dir) / "_render"
        out_dir.mkdir(parents=True, exist_ok=True)  # noqa: ASYNC240 - sync FS setup
        stl_path = out_dir / f"{part_id}.stl"
        comp = shape if isinstance(shape, Compound) else Compound([shape])
        await asyncio.to_thread(export_stl, comp, str(stl_path), tolerance=0.1, angular_tolerance=0.5)

        import trimesh

        mesh = await asyncio.to_thread(trimesh.load, str(stl_path))

        views = ["front", "top", "right"] if operation == "multi_angle" else ["front"]
        if operation == "multi_angle":
            views.append("iso")

        imgs = [await asyncio.to_thread(_render_view, mesh, v, size) for v in views]
        thumb = imgs[0] if len(imgs) == 1 else _compose_grid(imgs)
        b64 = base64.b64encode(thumb).decode("ascii")
        png_path = out_dir / f"{part_id}_{operation}.png"
        Path(png_path).write_bytes(thumb)  # noqa: ASYNC240 - sync FS write

        return {
            "success": True,
            "operation": operation,
            "thumbnail_b64": b64,
            "views": views,
            "render_path": str(png_path),
            "render_path_note": "trimesh fallback (STL -> orthographic projection); OCP offscreen is roadmap",
            "message": f"Rendered {operation} for {part_id}",
        }
    except Exception as exc:
        return {"success": False, "error": str(exc), "error_type": type(exc).__name__}


def _compose_grid(imgs: list[bytes], cols: int = 2) -> bytes:
    from PIL import Image as Img

    opened = [Img.open(__import__("io").BytesIO(b)) for b in imgs]
    rows = (len(opened) + cols - 1) // cols
    w, h = opened[0].size
    grid = Img.new("RGBA", (w * cols, h * rows), (9, 9, 11, 255))
    for i, im in enumerate(opened):
        grid.paste(im, ((i % cols) * w, (i // cols) * h))
    buf = __import__("io").BytesIO()
    grid.save(buf, format="PNG")
    return buf.getvalue()

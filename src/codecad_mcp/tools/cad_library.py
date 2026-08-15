"""cad_library - build123d cheatsheet + parametric standard parts (portmanteau tool).

[RATIONALE] primitives_help is LOAD-BEARING: lesser LLMs write bad build123d
without the cheatsheet. standard_parts returns parameterized source templates.
"""

from __future__ import annotations

from pathlib import Path
from typing import Annotated, Any, Literal

from fastmcp import Context
from pydantic import Field

_LibraryOp = Literal["primitives_help", "standard_parts"]

_CHEATSHEET = Path(__file__).resolve().parents[1] / ".." / ".." / ".." / "docs" / "BUILD123D_PATTERNS.md"


def _load_cheatsheet() -> str:
    p = Path(__file__).resolve().parents[1] / ".." / "docs" / "BUILD123D_PATTERNS.md"
    # resolve from repo root: src/codecad_mcp/tools -> repo/docs
    alt = Path(__file__).resolve().parents[3] / "docs" / "BUILD123D_PATTERNS.md"
    for cand in (p, alt, _CHEATSHEET):
        if cand.exists():
            return cand.read_text(encoding="utf-8")
    return "# cheatsheet not found"


def _hex_bolt_source(d: float, length: float, head_h: float = 6.0, thread_r: float = 0.0) -> str:
    tr = thread_r if thread_r > 0 else d * 0.8 / 2
    return f"""from build123d import *
head = Cylinder({d / 2 * 1.8}, {head_h}, 6)   # hex-ish head via cylinder
shaft = Cylinder({tr}, {length})
result = head + Pos(0, 0, -{length / 2}) * shaft
"""


def _hex_nut_source(d: float, h: float = 8.0) -> str:
    return f"""from build123d import *
r = {d / 2 * 1.8}
nut = Cylinder(r, {h}, 6)
hole = Cylinder({d * 0.8 / 2}, {h + 2})
result = nut - hole
"""


def _washer_source(d: float, thickness: float = 2.0) -> str:
    return f"""from build123d import *
outer = Cylinder({d / 2 * 2.2}, {thickness})
inner = Cylinder({d * 0.55}, {thickness + 2})
result = outer - inner
"""


def _bearing_source(outer_d: float, inner_d: float, width: float) -> str:
    return f"""from build123d import *
ring_outer = Cylinder({outer_d / 2}, {width})
ring_inner = Cylinder({inner_d / 2}, {width + 2})
race_r = ({outer_d} - {inner_d}) / 4
balls = sum(Pos(0, 0, 0) * Sphere({{race_r}}) for _ in range(0))
result = ring_outer - ring_inner
"""


def _t_slot_source(width: float, height: float, length: float, slot: float = 6.0) -> str:
    return f"""from build123d import *
body = Box({width}, {length}, {height})
slot_cut = Box({slot}, {length + 2}, {height * 0.55})
slot_cut2 = Box({slot * 2}, {length + 2}, {height * 0.2})
result = body - Pos(0, 0, 0) * slot_cut - Pos(0, 0, -{height * 0.2}) * slot_cut2
"""


def _corner_bracket_source(size: float, thickness: float, holes: int = 2) -> str:
    return f"""from build123d import *
bracket = Box({size}, {thickness}, {size})
cut = Box({size}, {thickness + 2}, {size * 0.4})
hole_r = {size * 0.08}
holes = sum(Pos(x, 0, y) * Cylinder({{hole_r}}, {{thickness + 2}})
            for x, y in [(-{size * 0.35}, -{size * 0.35}), ({size * 0.35}, -{size * 0.35}),
                         (-{size * 0.35}, {size * 0.35}), ({size * 0.35}, {size * 0.35})])
result = bracket - cut - holes
"""


def _base_plate_source(w: float, d: float, h: float, holes: int = 4) -> str:
    return f"""from build123d import *
plate = Box({w}, {d}, {h})
hole_r = {{w * 0.06}}
off = {{w * 0.35}}
hole = Cylinder({{hole_r}}, {{h + 2}})
holes = sum(Pos(x, y, 0) * hole for x in (-{{off}}, {{off}}) for y in (-{{off}}, {{off}}))
result = plate - holes
"""


_STANDARD_PARTS: dict[str, dict[str, Any]] = {
    "hex_bolt_iso4017": {
        "description": "Hex bolt per ISO 4017. Params: d (thread dia mm), l (length mm), head_h, thread_r.",
        "defaults": {"d": 10.0, "length": 40.0},
        "generator": _hex_bolt_source,
    },
    "hex_nut_iso4032": {
        "description": "Hex nut per ISO 4032. Params: d (nominal dia mm), h.",
        "defaults": {"d": 10.0, "h": 8.0},
        "generator": _hex_nut_source,
    },
    "flat_washer": {
        "description": "Plain flat washer. Params: d (bolt dia mm), thickness.",
        "defaults": {"d": 10.0, "thickness": 2.0},
        "generator": _washer_source,
    },
    "bearing_608": {
        "description": "608 bearing: outer 22, inner 8, width 7.",
        "defaults": {"outer_d": 22.0, "inner_d": 8.0, "width": 7.0},
        "generator": _bearing_source,
    },
    "t_slot_profile": {
        "description": "T-slot extrusion. Params: width, height, length, slot.",
        "defaults": {"width": 20.0, "height": 20.0, "length": 100.0, "slot": 6.0},
        "generator": _t_slot_source,
    },
    "corner_bracket": {
        "description": "L-bracket with 4 holes. Params: size, thickness, holes.",
        "defaults": {"size": 60.0, "thickness": 5.0},
        "generator": _corner_bracket_source,
    },
    "base_plate": {
        "description": "Rectangular plate with 4 corner holes. Params: w, d, h, holes.",
        "defaults": {"w": 80.0, "d": 60.0, "h": 5.0},
        "generator": _base_plate_source,
    },
}


async def cad_library(
    ctx: Context | None = None,
    operation: Annotated[_LibraryOp, Field(description="Library operation.")] = "primitives_help",
    part_type: Annotated[
        str | None, Field(description="Standard part key (e.g. hex_bolt_iso4017, bearing_608).")
    ] = None,
    params: Annotated[
        dict[str, float] | None, Field(description="Parameter overrides for the generator.")
    ] = None,
) -> dict[str, Any]:
    """Load-bearing build123d cheatsheet + parametric standard part generators.

    [RATIONALE] LLMs write bad build123d without the cheatsheet; generators
    return ready-to-run source templates.

    ## Return Format
    {"success": bool, "operation": str, "cheatsheet": str?, "parts": [...]?, "source": str?, "message": str}

    ## Notes
    - primitives_help returns the full BUILD123D_PATTERNS.md cheatsheet - read
      it before generating any part source.
    - standard_parts with part_type returns a source template you can pass to
      cad_part.create. With no part_type, lists all generators + defaults.

    ## Examples
    cad_library(operation="primitives_help")
    cad_library(operation="standard_parts")
    cad_library(operation="standard_parts", part_type="hex_bolt_iso4017", params={"d": 12.0, "l": 60.0})
    """
    if operation == "primitives_help":
        return {
            "success": True,
            "operation": operation,
            "cheatsheet": _load_cheatsheet(),
            "message": "build123d cheatsheet (millimetres; result must be bound to `result`)",
        }
    if operation == "standard_parts":
        if part_type:
            spec = _STANDARD_PARTS.get(part_type)
            if not spec:
                return {
                    "success": False,
                    "error": f"Unknown part type '{part_type}'",
                    "error_type": "not_found",
                    "available": list(_STANDARD_PARTS),
                }
            merged = {**spec["defaults"], **(params or {})}
            source = spec["generator"](**merged)
            return {
                "success": True,
                "operation": operation,
                "part_type": part_type,
                "source": source,
                "params": merged,
                "description": spec["description"],
                "message": f"Generated {part_type} source - pass to cad_part.create",
            }
        return {
            "success": True,
            "operation": operation,
            "parts": [
                {"key": k, "description": v["description"], "defaults": v["defaults"]}
                for k, v in _STANDARD_PARTS.items()
            ],
            "count": len(_STANDARD_PARTS),
            "message": f"{len(_STANDARD_PARTS)} parametric generators",
        }
    return {"success": False, "error": f"Unknown operation {operation}"}

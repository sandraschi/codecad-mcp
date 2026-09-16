"""cad_library - build123d cheatsheet + starter templates (portmanteau tool).

[RATIONALE] primitives_help is LOAD-BEARING: LLMs write bad build123d without the
cheatsheet. `templates` returns three working, parameterised starting points that
also serve as few-shot examples of idiomatic build123d.

These are NOT a parts catalogue. Commodity hardware (bolts, nuts, washers,
bearings) should be downloaded as certified STEP from a supplier, not modelled
here - see docs/TOOLS.md.
"""

from __future__ import annotations

from pathlib import Path
from typing import Annotated, Any, Literal

from fastmcp import Context
from pydantic import Field

_LibraryOp = Literal["primitives_help", "templates", "standard_parts"]

# Repo root is 3 levels up from this file: src/codecad_mcp/tools/cad_library.py
_REPO_ROOT = Path(__file__).resolve().parents[3]
_CHEATSHEET = _REPO_ROOT / "docs" / "BUILD123D_PATTERNS.md"


def _load_cheatsheet() -> str:
    """Load docs/BUILD123D_PATTERNS.md; the file is load-bearing for part quality."""
    if _CHEATSHEET.exists():
        return _CHEATSHEET.read_text(encoding="utf-8")
    return "# cheatsheet not found - expected at docs/BUILD123D_PATTERNS.md"


def _mounting_plate_source(w: float, d: float, h: float, hole_d: float, inset: float) -> str:
    """Plate with a 4-hole corner pattern. Teaches Box + Pos + boolean subtract."""
    return f"""from build123d import *

# Mounting plate: rectangular plate with a 4-hole corner pattern.
# Edit the variables below to make a variant - this is the parametric part.
w, d, h = {w}, {d}, {h}          # width, depth, thickness (mm)
hole_d, inset = {hole_d}, {inset}  # hole diameter, edge inset (mm)

plate = Box(w, d, h)
hole = Cylinder(hole_d / 2, h + 2)
xs = (-(w / 2 - inset), w / 2 - inset)
ys = (-(d / 2 - inset), d / 2 - inset)

result = plate
for x in xs:
    for y in ys:
        result = result - Pos(x, y, 0) * hole
"""


def _corner_bracket_source(arm: float, thickness: float, width: float, hole_d: float) -> str:
    """L-bracket: two plates unioned at 90 deg. Teaches union + holes in both arms."""
    return f"""from build123d import *

# L-bracket: two plates joined at 90 degrees, one hole in each arm.
# Edit the variables below to make a variant - this is the parametric part.
arm, thickness, width = {arm}, {thickness}, {width}  # arm length, plate thickness, width (mm)
hole_d, inset = {hole_d}, arm * 0.25                 # hole diameter, hole inset (mm)

horizontal = Box(arm, width, thickness)
vertical = Pos(0, 0, arm / 2) * Box(thickness, width, arm)
bracket = horizontal + vertical

hole = Cylinder(hole_d / 2, thickness * 3)
result = bracket
for spot in (
    Pos(arm / 2 - inset, 0, 0),
    Pos(0, 0, arm - inset),
):
    result = result - spot * hole
"""


def _t_slot_source(width: float, height: float, length: float, slot: float) -> str:
    """T-slot extrusion profile. Teaches multi-cut boolean on a prismatic body."""
    return f"""from build123d import *

# T-slot extrusion: a prismatic bar with a T-slot down its length.
# Edit the variables below to make a variant - this is the parametric part.
width, height, length = {width}, {height}, {length}  # cross-section + length (mm)
slot, lip = {slot}, {slot} * 0.5                     # slot width, slot lip (mm)

body = Box(width, length, height)
opening = Box(lip, length + 2, slot)
cavity = Box(slot * 2, length + 2, slot)
result = body - Pos(0, 0, height / 2 - slot / 2) * opening
result = result - Pos(0, 0, height / 2 - slot - slot / 2) * cavity
"""


_TEMPLATES: dict[str, dict[str, Any]] = {
    "mounting_plate": {
        "description": "Rectangular plate with a 4-hole corner pattern. Params: w, d, h, hole_d, inset.",
        "defaults": {"w": 80.0, "d": 60.0, "h": 5.0, "hole_d": 4.5, "inset": 8.0},
        "generator": _mounting_plate_source,
        "teaches": "Box + Pos placement + boolean subtract in a loop",
    },
    "corner_bracket": {
        "description": "L-bracket with one hole per arm. Params: arm, thickness, width, hole_d.",
        "defaults": {"arm": 60.0, "thickness": 5.0, "width": 30.0, "hole_d": 4.5},
        "generator": _corner_bracket_source,
        "teaches": "union of two plates + holes on different axes",
    },
    "t_slot_profile": {
        "description": "T-slot extrusion bar. Params: width, height, length, slot.",
        "defaults": {"width": 20.0, "height": 20.0, "length": 100.0, "slot": 6.0},
        "generator": _t_slot_source,
        "teaches": "multi-cut boolean on a prismatic body",
    },
}


async def cad_library(
    ctx: Context | None = None,
    operation: Annotated[_LibraryOp, Field(description="Library operation.")] = "primitives_help",
    part_type: Annotated[
        str | None,
        Field(description="Template key: mounting_plate | corner_bracket | t_slot_profile."),
    ] = None,
    params: Annotated[
        dict[str, float] | None, Field(description="Parameter overrides for the template.")
    ] = None,
) -> dict[str, Any]:
    """Load-bearing build123d cheatsheet + parameterised starter templates.

    [RATIONALE] LLMs write bad build123d without the cheatsheet. `templates`
    returns working source you can adapt, and doubles as few-shot material.

    ## Return Format
    {"success": bool, "operation": str, "cheatsheet": str?, "parts": [...]?, "source": str?, "message": str}

    ## Notes
    - primitives_help returns the full BUILD123D_PATTERNS.md cheatsheet - read it
      before generating any part source.
    - templates with part_type returns a runnable source template for
      cad_part.create. With no part_type it lists the templates and defaults.
    - These are STARTING POINTS, not a parts catalogue. For commodity hardware
      (bolts, nuts, washers, bearings) download a certified STEP instead.
    - `standard_parts` is accepted as a legacy alias of `templates`.

    ## Examples
    cad_library(operation="primitives_help")
    cad_library(operation="templates")
    cad_library(operation="templates", part_type="mounting_plate", params={"w": 120.0, "hole_d": 5.5})
    """
    if operation == "primitives_help":
        return {
            "success": True,
            "operation": operation,
            "cheatsheet": _load_cheatsheet(),
            "message": "build123d cheatsheet (millimetres; result must be bound to `result`)",
        }

    if operation in ("templates", "standard_parts"):
        if part_type:
            spec = _TEMPLATES.get(part_type)
            if not spec:
                return {
                    "success": False,
                    "error": f"Unknown template '{part_type}'",
                    "error_type": "not_found",
                    "available": list(_TEMPLATES),
                    "note": "Commodity hardware (bolts/nuts/washers/bearings) is not modelled here.",
                }
            merged = {**spec["defaults"], **(params or {})}
            source = spec["generator"](**merged)
            return {
                "success": True,
                "operation": "templates",
                "part_type": part_type,
                "source": source,
                "params": merged,
                "description": spec["description"],
                "teaches": spec["teaches"],
                "message": f"Generated {part_type} source - pass to cad_part.create, then edit the variables",
            }
        return {
            "success": True,
            "operation": "templates",
            "parts": [
                {
                    "key": k,
                    "description": v["description"],
                    "defaults": v["defaults"],
                    "teaches": v["teaches"],
                }
                for k, v in _TEMPLATES.items()
            ],
            "count": len(_TEMPLATES),
            "message": (
                f"{len(_TEMPLATES)} parameterised starter templates "
                "(not a parts catalogue - download commodity hardware instead)"
            ),
        }

    return {"success": False, "error": f"Unknown operation {operation}"}

"""cad_part + cad_export acceptance tests - including the STEP round-trip."""

import asyncio

import pytest

from codecad_mcp import depot
from codecad_mcp.tools.cad_part import cad_part

BRACKET_SOURCE = """from build123d import *
b = Box(50, 30, 6)
cb = Cylinder(6, 3)
th = Cylinder(3, 12)
b = b - Pos(16, 8, 3) * cb - Pos(16, 8, 0) * th
b = b - Pos(-16, 8, 3) * cb - Pos(-16, 8, 0) * th
b = b - Pos(16, -8, 3) * cb - Pos(16, -8, 0) * th
b = b - Pos(-16, -8, 3) * cb - Pos(-16, -8, 0) * th
result = b
"""


@pytest.mark.asyncio
async def test_create_bracket():
    out = await cad_part(operation="create", name="bracket", source=BRACKET_SOURCE)
    assert out["success"] is True, out
    part = out["part"]
    assert part["watertight"] is True
    assert part["volume_cm3"] > 0
    return part


@pytest.mark.asyncio
async def test_step_round_trip_volume_within_01_percent():
    """Acceptance: create -> STEP -> re-import -> volume within 0.1%."""
    part = await test_create_bracket()
    rec = depot.get_part(part["id"])

    from build123d import import_step

    shape = await asyncio.to_thread(import_step, str(rec["step_path"]))
    # build123d reports mm^3; the depot stores cm^3. Compare like for like.
    imported_volume_cm3 = float(shape.volume) / 1000.0
    orig = rec["volume_cm3"]
    assert abs(imported_volume_cm3 - orig) / orig < 0.001, f"{imported_volume_cm3} vs {orig}"


@pytest.mark.asyncio
async def test_edit_creates_version_chain():
    part = await test_create_bracket()
    out = await cad_part(operation="edit", part_id=part["id"], source=BRACKET_SOURCE)
    assert out["success"] is True
    assert out["part"]["version"] == 2
    rec = depot.get_part(part["id"])
    assert rec["version"] == 2


@pytest.mark.asyncio
async def test_list_and_get_source():
    part = await test_create_bracket()
    lst = await cad_part(operation="list")
    assert lst["success"] is True
    assert any(p["id"] == part["id"] for p in lst["parts"])
    src = await cad_part(operation="get_source", part_id=part["id"])
    assert src["success"] is True
    assert "build123d" in src["source"]


@pytest.mark.asyncio
async def test_delete():
    part = await test_create_bracket()
    out = await cad_part(operation="delete", part_id=part["id"])
    assert out["success"] is True
    gone = await cad_part(operation="get_source", part_id=part["id"])
    assert gone["success"] is False
    assert gone["error_type"] == "not_found"


@pytest.mark.asyncio
async def test_import_allowlist_blocks_os():
    out = await cad_part(operation="create", name="evil", source="import os\nresult = None")
    assert out["success"] is False
    assert "not allowed" in out["error"].lower()


@pytest.mark.asyncio
async def test_missing_result_reported():
    out = await cad_part(operation="create", name="nope", source="x = 1 + 1")
    assert out["success"] is False
    assert "result" in out["error"].lower()


@pytest.mark.asyncio
async def test_unknown_op():
    out = await cad_part(operation="frobnicate", source="x")
    assert out["success"] is False

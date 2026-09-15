"""Regression tests for the export formats and Prefab cards.

These lock in the 2026-09-15 assfix fixes: `3mf`, `dxf`, and `technical_drawing`
were advertised but broken (build123d has no `export_3mf`/`export_dxf`, and
`ExportSVG` has no `view_planes` kwarg), and `show_part_card` raised because
`Div`/`Row` were called with positional args / unknown fields.
"""

import xml.etree.ElementTree as ET
import zipfile

import pytest

from codecad_mcp.tools.cad_export import cad_export
from codecad_mcp.tools.cad_part import cad_part

SRC = "from build123d import *\nresult = Box(20, 10, 5)\n"


async def _part_id() -> str:
    out = await cad_part(operation="create", name="fmt", source=SRC)
    assert out["success"] is True, out
    return out["part"]["id"]


@pytest.mark.asyncio
async def test_export_3mf_is_a_valid_opc_package():
    pid = await _part_id()
    out = await cad_export(operation="3mf", part_id=pid)
    assert out["success"] is True, out

    with zipfile.ZipFile(out["path"]) as zf:
        assert zf.testzip() is None
        assert set(zf.namelist()) == {"[Content_Types].xml", "_rels/.rels", "3D/3dmodel.model"}
        for name in zf.namelist():
            ET.fromstring(zf.read(name))  # every part must be well-formed XML
        model = zf.read("3D/3dmodel.model").decode("utf-8")

    assert model.count("<vertex") > 0
    assert model.count("<triangle") > 0
    assert 'unit="millimeter"' in model


@pytest.mark.asyncio
async def test_export_dxf_writes_a_cross_section_outline():
    from pathlib import Path

    pid = await _part_id()
    out = await cad_export(operation="dxf", part_id=pid)
    assert out["success"] is True, out
    assert out["format"] == "dxf"
    text = Path(out["path"]).read_text(encoding="utf-8", errors="replace")
    assert "SECTION" in text.upper()


@pytest.mark.asyncio
async def test_technical_drawing_writes_orthographic_views():
    pid = await _part_id()
    out = await cad_export(operation="technical_drawing", part_id=pid)
    assert out["success"] is True, out
    assert out["format"] == "svg"
    assert set(out["paths"]) >= {"front", "top", "right"}
    for view, path in out["paths"].items():
        root = ET.parse(path).getroot()  # valid SVG XML
        assert root.tag.endswith("svg"), view


@pytest.mark.asyncio
async def test_all_advertised_export_ops_work():
    """README/glama advertise 6 formats - every one must actually produce a file."""
    from pathlib import Path

    pid = await _part_id()
    for op in ("step", "stl", "3mf", "dxf", "gltf", "technical_drawing"):
        out = await cad_export(operation=op, part_id=pid)
        assert out["success"] is True, f"{op} failed: {out}"
        assert Path(out["path"]).stat().st_size > 0, op


@pytest.mark.asyncio
async def test_export_unknown_part_is_honest():
    out = await cad_export(operation="step", part_id="does-not-exist")
    assert out["success"] is False
    assert out["error_type"] == "not_found"


@pytest.mark.asyncio
async def test_prefab_cards_render_without_raising():
    from codecad_mcp.tools.prefab_cards import show_depot_card, show_part_card

    pid = await _part_id()
    part_card = await show_part_card(part_id=pid)
    assert part_card.structured_content is not None
    assert pid in str(part_card.content)

    depot_card = await show_depot_card(limit=5)
    assert depot_card.structured_content is not None
    assert "parts in depot" in str(depot_card.content)


@pytest.mark.asyncio
async def test_prefab_part_card_handles_unknown_id():
    from codecad_mcp.tools.prefab_cards import show_part_card

    card = await show_part_card(part_id="nope")
    assert "No part nope" in str(card.content)
    assert card.structured_content is not None

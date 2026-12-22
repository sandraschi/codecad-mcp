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
async def test_technical_drawing_shows_hole_and_hidden_edges():
    """A drilled 40x30x10 box: hole is a visible circle from the top, hidden dashes from the side."""
    src = "from build123d import *\nresult = Box(40, 30, 10) - Cylinder(5, 10)\n"
    part = await cad_part(operation="create", name="drilled", source=src)
    assert part["success"] is True, part
    out = await cad_export(operation="technical_drawing", part_id=part["part"]["id"])
    assert out["success"] is True, out
    assert set(out["paths"]) == {"front", "top", "right", "iso"}

    def layer(view: str, kind: str) -> ET.Element | None:
        return ET.parse(out["paths"][view]).getroot().find(f".//*[@id='{view}-{kind}']")

    def spans(group: ET.Element) -> tuple[float, float]:
        lines = group.findall("{*}line")
        xs = [float(ln.attrib[k]) for ln in lines for k in ("x1", "x2")]
        ys = [float(ln.attrib[k]) for ln in lines for k in ("y1", "y2")]
        return max(xs) - min(xs), max(ys) - min(ys)

    top = layer("top", "visible")
    assert top is not None
    assert spans(top) == pytest.approx((40, 30), abs=1e-3)
    assert [float(c.attrib["r"]) for c in top.findall("{*}circle")] == pytest.approx([5.0])

    for view, outline in (("front", (40, 10)), ("right", (30, 10))):
        visible, hidden = layer(view, "visible"), layer(view, "hidden")
        assert visible is not None and hidden is not None, view
        assert spans(visible) == pytest.approx(outline, abs=1e-3), view
        assert hidden.attrib.get("stroke-dasharray"), view
        assert spans(hidden) == pytest.approx((10, 10), abs=1e-3), view  # hole diameter x depth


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

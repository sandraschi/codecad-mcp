"""cad_export + cad_render + cad_library + server REST tests."""

import pytest

from codecad_mcp.tools.cad_library import cad_library
from codecad_mcp.tools.cad_part import cad_part

SIMPLE_SOURCE = "from build123d import *\nresult = Box(40, 20, 5)\n"


@pytest.mark.asyncio
async def test_export_step():
    from codecad_mcp.tools.cad_export import cad_export

    part = (await cad_part(operation="create", name="simple", source=SIMPLE_SOURCE))["part"]
    out = await cad_export(operation="step", part_id=part["id"])
    assert out["success"] is True, out
    assert out["format"] == "step"
    import os

    assert os.path.getsize(out["path"]) > 0  # noqa: ASYNC240 - sync check in test


@pytest.mark.asyncio
async def test_export_stl_defaults():
    from codecad_mcp.tools.cad_export import cad_export

    part = (await cad_part(operation="create", name="simple", source=SIMPLE_SOURCE))["part"]
    out = await cad_export(operation="stl", part_id=part["id"])
    assert out["success"] is True


@pytest.mark.asyncio
async def test_render_preview():
    from codecad_mcp.tools.cad_render import cad_render

    part = (await cad_part(operation="create", name="simple", source=SIMPLE_SOURCE))["part"]
    out = await cad_render(operation="preview_png", part_id=part["id"])
    assert out["success"] is True, out
    assert out["thumbnail_b64"]
    import base64

    raw = base64.b64decode(out["thumbnail_b64"])
    assert raw[:8] == b"\x89PNG\r\n\x1a\n"


@pytest.mark.asyncio
async def test_render_multi_angle():
    from codecad_mcp.tools.cad_render import cad_render

    part = (await cad_part(operation="create", name="simple", source=SIMPLE_SOURCE))["part"]
    out = await cad_render(operation="multi_angle", part_id=part["id"])
    assert out["success"] is True
    assert "iso" in out["views"]


@pytest.mark.asyncio
async def test_primitives_help_load_bearing():
    out = await cad_library(operation="primitives_help")
    assert out["success"] is True
    assert "result" in out["cheatsheet"]
    assert "Box" in out["cheatsheet"]


@pytest.mark.asyncio
async def test_templates_list():
    out = await cad_library(operation="templates")
    assert out["success"] is True
    assert out["count"] == 3
    keys = {p["key"] for p in out["parts"]}
    assert keys == {"mounting_plate", "corner_bracket", "t_slot_profile"}
    # every template must declare what it teaches (few-shot value)
    assert all(p["teaches"] for p in out["parts"])


@pytest.mark.asyncio
async def test_standard_parts_is_a_legacy_alias():
    out = await cad_library(operation="standard_parts")
    assert out["success"] is True
    assert out["operation"] == "templates"
    assert out["count"] == 3


@pytest.mark.asyncio
async def test_every_template_compiles():
    """A template that cannot run is worse than no template."""
    for key in ("mounting_plate", "corner_bracket", "t_slot_profile"):
        out = await cad_library(operation="templates", part_type=key)
        assert out["success"] is True, out
        assert "result" in out["source"]
        res = await cad_part(operation="create", name=f"tpl_{key}", source=out["source"])
        assert res["success"] is True, f"{key} produced unrunnable source: {res.get('error')}"
        assert res["part"]["watertight"] is True, key


@pytest.mark.asyncio
async def test_template_params_override_defaults():
    out = await cad_library(
        operation="templates", part_type="mounting_plate", params={"w": 120.0, "hole_d": 5.5}
    )
    assert out["success"] is True
    assert out["params"]["w"] == 120.0
    assert out["params"]["hole_d"] == 5.5
    assert "120.0" in out["source"]


@pytest.mark.asyncio
async def test_commodity_hardware_is_not_modelled():
    """Bolts/nuts/washers/bearings were removed - download a certified STEP instead."""
    for key in ("hex_bolt_iso4017", "hex_nut_iso4032", "flat_washer", "bearing_608"):
        out = await cad_library(operation="templates", part_type=key)
        assert out["success"] is False
        assert out["error_type"] == "not_found"


@pytest.mark.asyncio
async def test_volume_units_are_cm3_not_mm3():
    """A 20x10x5 mm box is exactly 1.0 cm3. This was 1000x wrong before 2026-09-16."""
    part = (
        await cad_part(
            operation="create",
            name="units",
            source="from build123d import *\nresult = Box(20, 10, 5)\n",
        )
    )["part"]
    assert part["volume_cm3"] == pytest.approx(1.0, abs=1e-6)
    # density defaults to 1.0 g/cm3, so a 1 cm3 part weighs 1 g
    assert part["mass_g"] == pytest.approx(1.0, abs=1e-6)


@pytest.mark.asyncio
async def test_mass_scales_with_density():
    part = (
        await cad_part(
            operation="create",
            name="alu",
            source="from build123d import *\nresult = Box(20, 10, 5)\n",
            density=2.7,
        )
    )["part"]
    assert part["mass_g"] == pytest.approx(2.7, abs=1e-6)


@pytest.mark.asyncio
async def test_server_health_and_tools():
    from fastapi.testclient import TestClient

    from codecad_mcp.server import app

    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["tool_count"] >= 5
        t = client.get("/api/tools")
        names = [x["name"] for x in t.json()["tools"]]
        assert "cad_part" in names
        assert "cad_export" in names
        d = client.get("/api/v1/diagnostics")
        assert d.json()["status"] == "ok"


@pytest.mark.asyncio
async def test_server_skills():
    from fastapi.testclient import TestClient

    from codecad_mcp.server import app

    with TestClient(app) as client:
        r = client.get("/api/skills")
        names = [s["name"] for s in r.json()["skills"]]
        assert any("codecad-expert" in n for n in names)

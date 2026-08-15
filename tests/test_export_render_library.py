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
async def test_standard_parts_list():
    out = await cad_library(operation="standard_parts")
    assert out["success"] is True
    assert out["count"] >= 7


@pytest.mark.asyncio
async def test_standard_part_generates_source():
    out = await cad_library(
        operation="standard_parts", part_type="hex_bolt_iso4017", params={"d": 12.0, "length": 60.0}
    )
    assert out["success"] is True
    assert "result =" in out["source"]
    # the generated source must be executable by cad_part
    res = await cad_part(operation="create", name="bolt", source=out["source"])
    assert res["success"] is True


@pytest.mark.asyncio
async def test_standard_part_unknown():
    out = await cad_library(operation="standard_parts", part_type="warp_drive")
    assert out["success"] is False
    assert out["error_type"] == "not_found"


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

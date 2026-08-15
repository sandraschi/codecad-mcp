"""Prefab UI cards for codecad (in-chat rich rendering)."""

from __future__ import annotations

from typing import Annotated

from fastmcp import Context
from fastmcp.server.server import ToolResult
from prefab_ui import PrefabApp
from prefab_ui.components import Div, Heading, Row
from pydantic import Field

from codecad_mcp import depot


async def show_part_card(
    ctx: Context | None = None,
    part_id: Annotated[str, Field(description="Depot part id.")] = "",
) -> ToolResult:
    """Render a depot part as an in-chat Prefab card (mass properties + version)."""
    rec = depot.get_part(part_id) if part_id else None
    if not rec:
        plain = f"No part {part_id}"
    else:
        plain = (
            f"Part {rec['id']} v{rec['version']}: {rec['volume_cm3']} cm3, "
            f"watertight {rec['watertight']}, mass {rec['mass_g']} g"
        )
    with PrefabApp(title="Part") as app:
        if not rec:
            Div("not found")
        else:
            Heading(rec["id"])
            Row(label="Version", value=str(rec["version"]))
            Row(label="Volume cm3", value=str(rec["volume_cm3"]))
            Row(label="Watertight", value=str(rec["watertight"]))
            Row(label="Mass g", value=str(rec["mass_g"]))
            Div(str(rec["step_path"]))
    return ToolResult(content=plain, structured_content=app)


async def show_depot_card(
    ctx: Context | None = None,
    limit: Annotated[int, Field(description="Max parts.")] = 10,
) -> ToolResult:
    """Render the part depot as an in-chat Prefab card."""
    parts = depot.list_parts(limit=limit)
    plain = f"{len(parts)} parts in depot"
    with PrefabApp(title="Part Depot") as app:
        Heading(f"{len(parts)} parts")
        for p in parts:
            Row(label=p["id"], value=f"v{p['version']} {p['volume_cm3']} cm3 wt={p['watertight']}")
    return ToolResult(content=plain, structured_content=app)

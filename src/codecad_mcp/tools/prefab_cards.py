"""Prefab UI cards for codecad (in-chat rich rendering).

`prefab_ui` components are pydantic models with a fixed field set, and children
are tracked through a ContextVar - so every component MUST be built with the
context-manager pattern. `Row` has no `label` / `value` fields and `Div` takes
no positional argument, so cards are built from real fields only.

Registered with `@mcp.tool(app=True)` in `server.py`.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastmcp import Context
from fastmcp.tools.base import ToolResult
from prefab_ui.app import PrefabApp
from prefab_ui.components import (
    Badge,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Column,
    DataTable,
    DataTableColumn,
    Metric,
    Text,
)
from pydantic import Field

from codecad_mcp import depot


async def show_part_card(
    ctx: Context | None = None,
    part_id: Annotated[str, Field(description="Depot part id.")] = "",
) -> ToolResult:
    """Render a depot part as an in-chat Prefab card (mass properties + version).

    ## Return Format
    ToolResult: plain-text summary in `content`, Prefab card in `structured_content`.
    An unknown part id renders a "not found" card instead of raising.

    ## Examples
    show_part_card(part_id="abc123")
    """
    rec = depot.get_part(part_id) if part_id else None
    if not rec:
        plain = f"No part {part_id}"
    else:
        plain = (
            f"Part {rec['id']} v{rec['version']}: {rec['volume_cm3']} cm3, "
            f"watertight {rec['watertight']}, mass {rec['mass_g']} g"
        )

    with Column(gap=3) as view, Card(css_class="w-full"):
        with CardHeader():
            CardTitle(f"Part {part_id}" if rec else "Part not found")
            if rec:
                CardDescription(f"v{rec['version']}  -  {rec['step_path']}")
            else:
                CardDescription(f"No depot part with id '{part_id}'")
        with CardContent():
            if rec:
                with Column(gap=2):
                    Metric(label="Volume (cm3)", value=str(rec["volume_cm3"]))
                    Metric(label="Mass (g)", value=str(rec["mass_g"]))
                    Metric(label="Watertight", value=str(rec["watertight"]))
                    Metric(label="Version", value=str(rec["version"]))
            else:
                Text("Create a part first: cad_part(operation='create', source=..., name=...)")

    return ToolResult(content=plain, structured_content=PrefabApp(view=view, title="Part"))


async def show_depot_card(
    ctx: Context | None = None,
    limit: Annotated[int, Field(description="Max parts.")] = 10,
) -> ToolResult:
    """Render the part depot as an in-chat Prefab card.

    ## Return Format
    ToolResult: plain-text summary in `content`, Prefab DataTable in
    `structured_content` (columns: id, name, version, volume_cm3, watertight).

    ## Examples
    show_depot_card(limit=20)
    """
    parts = depot.list_parts(limit=limit)
    plain = f"{len(parts)} parts in depot"
    watertight_count = sum(1 for p in parts if p["watertight"])

    # prefab_ui types `rows` as a list of `dict[str, Any] | ExpandableRow`; a plain
    # `list[dict[str, Any]]` fails pyright's invariance check, so keep it as Any.
    rows: Any = [
        {
            "id": p["id"],
            "name": p.get("name") or "",
            "version": str(p["version"]),
            "volume_cm3": str(p["volume_cm3"]),
            "watertight": "yes" if p["watertight"] else "no",
        }
        for p in parts
    ]

    with Column(gap=3) as view, Card(css_class="w-full"):
        with CardHeader():
            CardTitle("Part Depot")
            Badge(f"{len(parts)} parts", variant="secondary")
            Badge(f"{watertight_count} watertight", variant="success")
        with CardContent():
            if rows:
                DataTable(
                    columns=[
                        DataTableColumn(key="id", header="ID", sortable=True),
                        DataTableColumn(key="name", header="Name", sortable=True),
                        DataTableColumn(key="version", header="Ver", width="70px"),
                        DataTableColumn(key="volume_cm3", header="Volume (cm3)", sortable=True),
                        DataTableColumn(key="watertight", header="Watertight", width="110px"),
                    ],
                    rows=rows,
                    search=True,
                    paginated=True,
                )
            else:
                Text("Depot empty. Create a part: cad_part(operation='create', ...)")

    return ToolResult(content=plain, structured_content=PrefabApp(view=view, title="Part Depot"))

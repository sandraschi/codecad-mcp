"""Regression test: create, export and render must work over stdio, as MCP clients use it.

On Windows, a child process inheriting the server's stdin pipe, or a native DLL
loaded while the server reads that pipe, hung every call. In-process tests never
saw it.
"""

import sys

import pytest
from fastmcp import Client
from fastmcp.client.transports import StdioTransport


@pytest.mark.asyncio
async def test_create_export_render_over_stdio(tmp_path):
    transport = StdioTransport(
        sys.executable,
        ["-m", "codecad_mcp"],
        env={
            "CODECAD_PARTS_DIR": str(tmp_path / "parts"),
            "CODECAD_EXPORTS_DIR": str(tmp_path / "exports"),
            "CODECAD_EXEC_TIMEOUT_SECONDS": "30",
        },
    )
    async with Client(transport, timeout=60) as client:
        result = await client.call_tool(
            "cad_part",
            {
                "operation": "create",
                "name": "stdio",
                "source": "from build123d import *\nresult = Box(2, 2, 2)",
            },
        )
        out = result.structured_content
        assert out["success"] is True, out
        assert out["part"]["watertight"] is True

        pid = out["part"]["id"]
        for tool, operation in (("cad_export", "stl"), ("cad_render", "preview_png")):
            result = await client.call_tool(tool, {"operation": operation, "part_id": pid})
            assert result.structured_content["success"] is True, (tool, result.structured_content)

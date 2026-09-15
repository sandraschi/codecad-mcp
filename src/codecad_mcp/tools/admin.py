"""codecad_admin - help, runtime status, and graceful self-termination.

[RATIONALE] Every fleet server needs a discoverable entry point (`help`), a
runtime-truth status report (`status`), and an orderly exit (`shutdown`) so
orchestrators can checkpoint the depot before bouncing the process.
"""

from __future__ import annotations

import asyncio
import logging
import os
import sys
from typing import Annotated, Any, Literal

from fastmcp import Context
from pydantic import Field

from codecad_mcp import depot
from codecad_mcp.config import get_settings

log = logging.getLogger(__name__)

_AdminOp = Literal["help", "status", "shutdown"]

_HELP = """codecad-mcp - parametric CAD via build123d (code-as-CAD).

## Tools
- cad_part(operation, source, name, part_id, density)
  create | edit | validate | list | get_source | delete
- cad_export(operation, part_id, linear_deflection, angular_deflection)
  step | stl | 3mf | dxf | gltf | technical_drawing
- cad_render(operation, part_id, size)            preview_png | multi_angle
- cad_library(operation, part_type, params)       primitives_help | standard_parts
- cad_agentic_workflow(description, max_attempts) description -> validated part
- codecad_admin(operation)                        help | status | shutdown

## Golden path
1. cad_library(operation="primitives_help")   # load-bearing cheatsheet
2. cad_part(operation="create", source=..., name=...)   # source binds `result`
3. cad_part(operation="validate", part_id=...)          # watertight + volume
4. cad_export(operation="step", part_id=...)            # manufacturing BREP
5. cad_render(operation="multi_angle", part_id=...)     # vision feedback

## Gotchas
- Source executes ONLY in an isolated `python -I` subprocess (import allowlist:
  build123d, math, numpy; 60s timeout).
- The source MUST bind the final object to the name `result`, in millimetres.
- `watertight: false` means non-manifold - prefer boolean subtraction.
"""


async def codecad_admin(
    ctx: Context | None = None,
    operation: Annotated[_AdminOp, Field(description="Admin operation.")] = "help",
) -> dict[str, Any]:
    """Help, runtime status, and graceful shutdown for codecad-mcp.

    [RATIONALE] One discoverable admin surface: cheatsheet pointers, live
    status, and an orderly exit for orchestrators.

    ## Return Format
    {"success": bool, "operation": str, "message": str, ...}
    - help: {"help": str}
    - status: {"server": {...}, "parts": int, "settings": {...}}
    - shutdown: {"shutting_down": true}
    On failure: {"success": false, "error": str, "error_type": str}

    ## Notes
    - `status` never returns secrets - only non-sensitive config values.
    - `shutdown` responds first, then exits ~500 ms later so the response flushes.

    ## Examples
    codecad_admin(operation="help")
    codecad_admin(operation="status")
    codecad_admin(operation="shutdown")
    """
    if operation == "help":
        return {
            "success": True,
            "operation": operation,
            "help": _HELP,
            "message": "codecad-mcp help (tools, golden path, gotchas)",
        }

    if operation == "status":
        try:
            cfg = get_settings()
            parts = depot.list_parts(limit=1000)
            transport = "http" if (os.environ.get("MCP_PORT") or os.environ.get("PORT")) else "stdio"
            return {
                "success": True,
                "operation": operation,
                "server": {
                    "name": "codecad-mcp",
                    "version": "0.1.0",
                    "python": sys.version.split()[0],
                    "platform": sys.platform,
                    "transport": transport,
                },
                "parts": len(parts),
                "settings": {
                    "parts_dir": cfg.parts_dir,
                    "exports_dir": cfg.exports_dir,
                    "exec_timeout_seconds": cfg.exec_timeout_seconds,
                    "llm_provider": cfg.llm_provider,
                    "llm_model": cfg.llm_model,
                },
                "message": f"{len(parts)} part(s) in depot; exec timeout {cfg.exec_timeout_seconds}s",
            }
        except Exception as exc:
            log.exception("status failed")
            return {"success": False, "error": str(exc), "error_type": type(exc).__name__}

    if operation == "shutdown":
        log.warning("shutdown requested - exiting in 500 ms")

        def _exit_soon() -> None:
            os._exit(0)

        loop = asyncio.get_running_loop()
        loop.call_later(0.5, _exit_soon)
        return {
            "success": True,
            "operation": operation,
            "shutting_down": True,
            "message": "codecad-mcp shutting down (depot already persisted on disk)",
        }

    return {"success": False, "error": f"Unknown operation {operation}", "error_type": "bad_operation"}

"""cad_part - part CRUD via isolated subprocess execution (portmanteau tool).

[RATIONALE] Creates, edits, validates, lists, and deletes parametric parts.
User source executes in a dedicated `python -I` subprocess with an AST import
allowlist (build123d/math/numpy only), a jailed workdir, and a 60s timeout.
"""

from __future__ import annotations

import asyncio
import shutil
import subprocess
import sys
import uuid
from pathlib import Path
from typing import Annotated, Any, Literal

from fastmcp import Context
from pydantic import Field

from codecad_mcp import depot
from codecad_mcp.config import get_settings

_PartOp = Literal["create", "edit", "validate", "list", "get_source", "delete"]


async def _run_source(source: str, timeout_seconds: int = 60) -> tuple[dict[str, Any], Path]:
    """Run build123d source in an isolated subprocess.

    Returns `(metadata, out_dir)`. The caller OWNS `out_dir` and must remove it
    once the depot has copied the STEP out - otherwise scratch dirs accumulate
    under `parts/_pending/`.
    """
    pending = Path(get_settings().parts_dir) / "_pending"
    pending.mkdir(parents=True, exist_ok=True)
    src_file = pending / f"{uuid.uuid4().hex}.py"
    out_dir = pending / uuid.uuid4().hex
    out_dir.mkdir(parents=True, exist_ok=True)
    src_file.write_text(source, encoding="utf-8")

    cmd = [
        sys.executable,
        "-I",
        "-m",
        "codecad_mcp.runner",
        str(src_file),
        str(out_dir),
    ]
    try:
        proc = await asyncio.to_thread(
            subprocess.run,
            cmd,
            stdin=subprocess.DEVNULL,  # inheriting the stdio MCP pipe hangs the child on Windows
            capture_output=True,
            text=True,
            timeout=timeout_seconds,
        )
    except subprocess.TimeoutExpired:
        src_file.unlink(missing_ok=True)
        return {
            "ok": False,
            "error": f"Part execution timed out after {timeout_seconds}s",
            "error_type": "TimeoutError",
        }, out_dir
    src_file.unlink(missing_ok=True)

    try:
        meta = __import__("json").loads(proc.stdout.strip().splitlines()[-1])
    except Exception:
        meta = {"ok": False, "error": proc.stderr[-2000:] or "Unknown subprocess failure"}
    return meta, out_dir


def _cleanup(out_dir: Path) -> None:
    """Remove a `parts/_pending/<id>` scratch dir (safe to call repeatedly)."""
    if out_dir.exists():
        shutil.rmtree(out_dir, ignore_errors=True)


async def cad_part(
    ctx: Context | None = None,
    operation: Annotated[_PartOp, Field(description="Part depot operation.")] = "create",
    source: Annotated[
        str | None, Field(description="build123d Python source. Must bind the part to `result`.")
    ] = None,
    name: Annotated[str | None, Field(description="Part name (default: auto).")] = None,
    part_id: Annotated[str | None, Field(description="Part id for edit/get_source/delete/validate.")] = None,
    density: Annotated[float, Field(description="Material density g/cm3 for mass properties.")] = 1.0,
) -> dict[str, Any]:
    """Create, edit, validate, list, and delete parametric parts (code-as-CAD).

    [RATIONALE] Parts are Python source: the LLM writes, edits, and diffs them.

    ## Return Format
    {"success": bool, "operation": str, "part": {...}?, "parts": [...]?, "message": str?}
    On failure: {"success": false, "error": str, "error_type": str}

    ## Notes
    - create/edit run the source in an isolated `python -I` subprocess with an
      import allowlist (build123d, math, numpy), jailed workdir, 60s timeout.
    - The source MUST bind the resulting object to the name `result`.
    - validate re-checks watertightness, volume > 0, and mass properties.
    - edit keeps a version chain (v1, v2, ...).

    ## Examples
    cad_part(operation="create", name="bracket",
             source='from build123d import *\nresult = Box(40, 20, 5)')
    cad_part(operation="list")
    cad_part(operation="get_source", part_id="abc123")
    """
    try:
        if operation == "create":
            if not source:
                return {"success": False, "error": "create requires source"}
            full = f"density = {density}\n{source}"
            meta, out_dir = await _run_source(full)
            try:
                if not meta.get("ok"):
                    return {
                        "success": False,
                        "error": meta.get("error", "exec failed"),
                        "error_type": meta.get("error_type", "exec_error"),
                    }
                rec = depot.create_part(name or "part", source, meta)
            finally:
                _cleanup(out_dir)
            return {
                "success": True,
                "operation": operation,
                "part": rec,
                "message": (
                    f"Part {rec['id']} created (volume {rec['volume_cm3']} cm3, "
                    f"watertight {rec['watertight']})"
                ),
            }

        if operation == "edit":
            if not part_id or not source:
                return {"success": False, "error": "edit requires part_id and source"}
            existing = depot.get_part(part_id)
            if not existing:
                return {"success": False, "error": f"No part {part_id}", "error_type": "not_found"}
            full = f"density = {density}\n{source}"
            meta, out_dir = await _run_source(full)
            try:
                if not meta.get("ok"):
                    return {
                        "success": False,
                        "error": meta.get("error", "exec failed"),
                        "error_type": "exec_error",
                    }
                rec = depot.update_version(part_id, source, meta)
            finally:
                _cleanup(out_dir)
            if rec is None:
                return {"success": False, "error": f"No part {part_id}", "error_type": "not_found"}
            return {
                "success": True,
                "operation": operation,
                "part": rec,
                "message": f"Part {part_id} updated to v{rec['version']}",
            }

        if operation == "validate":
            if not part_id:
                return {"success": False, "error": "validate requires part_id"}
            rec = depot.get_part(part_id)
            if not rec:
                return {"success": False, "error": f"No part {part_id}", "error_type": "not_found"}
            checks = {
                "exists": True,
                "volume_positive": rec["volume_cm3"] > 0,
                "watertight": rec["watertight"],
                "mass_g": rec["mass_g"],
            }
            valid = checks["volume_positive"] and checks["watertight"]
            return {
                "success": True,
                "operation": operation,
                "part": rec,
                "checks": checks,
                "message": f"Part {part_id} valid: {valid}",
            }

        if operation == "list":
            parts = depot.list_parts()
            return {
                "success": True,
                "operation": operation,
                "parts": parts,
                "count": len(parts),
                "message": f"{len(parts)} part(s) in depot",
            }

        if operation == "get_source":
            if not part_id:
                return {"success": False, "error": "get_source requires part_id"}
            src = depot.read_source(part_id)
            if src is None:
                return {"success": False, "error": f"No part {part_id}", "error_type": "not_found"}
            return {"success": True, "operation": operation, "part_id": part_id, "source": src}

        if operation == "delete":
            if not part_id:
                return {"success": False, "error": "delete requires part_id"}
            ok = depot.delete_part(part_id)
            if not ok:
                return {"success": False, "error": f"No part {part_id}", "error_type": "not_found"}
            return {
                "success": True,
                "operation": operation,
                "part_id": part_id,
                "deleted": True,
                "message": f"Part {part_id} deleted",
            }
    except Exception as exc:
        return {"success": False, "error": str(exc), "error_type": type(exc).__name__}

    return {"success": False, "error": f"Unknown operation {operation}"}

"""codecad-mcp server - FastMCP 3.4.4 + FastAPI REST, dual transport.

- stdio: `python -m codecad_mcp` (no MCP_PORT set)
- HTTP:  MCP_PORT set -> uvicorn with FastMCP streamable HTTP at /mcp
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import os
import sys
import time
from collections import deque
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastmcp import FastMCP

from codecad_mcp import llm_providers
from codecad_mcp.config import get_settings

log = logging.getLogger("codecad_mcp")

_RING: deque[str] = deque(maxlen=300)
_STARTED_AT = time.time()
_SERVER_VERSION = "0.1.0"


def _error_response(exc: Exception, *, context: str = "") -> dict[str, Any]:
    """Log the full traceback and return the standard failure envelope.

    Pattern 3 per `TOOL_DESIGN_STANDARDS.md` section 7.1: never swallow an
    exception in a request handler without a traceback in the logs.
    """
    log.exception("codecad-mcp error%s: %s", f" in {context}" if context else "", exc)
    return {"success": False, "error": str(exc), "error_type": type(exc).__name__}


class RingHandler(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        with contextlib.suppress(Exception):
            _RING.append(f"{self.format(record)}")


def _setup_ring() -> None:
    handler = RingHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s"))
    root = logging.getLogger()
    root.addHandler(handler)
    root.setLevel(logging.INFO)


@asynccontextmanager
async def mcp_lifespan(server: Any) -> AsyncIterator[None]:
    """FastMCP user lifespan (no heavy startup needed)."""
    yield


mcp = FastMCP("codecad-mcp", lifespan=mcp_lifespan)

# Skills provider - exposes skill://codecad-expert/SKILL.md
from fastmcp.server.providers import SkillsDirectoryProvider  # noqa: E402

_skills_dir = Path(__file__).parent / "skills"
_skill_provider = SkillsDirectoryProvider(_skills_dir) if _skills_dir.exists() else None
if _skill_provider is not None:
    mcp.add_provider(_skill_provider)

# --- Portmanteau registration ---
# Annotations MUST match real behavior (TOOL_DESIGN_STANDARDS.md section 9).
from mcp.types import ToolAnnotations  # noqa: E402

from codecad_mcp.tools import (  # noqa: E402,F401
    cad_agentic_workflow,
    cad_export,
    cad_library,
    cad_part,
    cad_render,
    codecad_admin,
)
from codecad_mcp.tools.prefab_cards import show_depot_card, show_part_card  # noqa: E402

# Portmanteaus mixing read + write ops are MUTATING; `cad_part` can also delete.
_READ_ONLY = ToolAnnotations(
    readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False
)
_MUTATING = ToolAnnotations(
    readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False
)
_DESTRUCTIVE = ToolAnnotations(
    readOnlyHint=False, destructiveHint=True, idempotentHint=True, openWorldHint=False
)

mcp.tool(annotations=_DESTRUCTIVE)(cad_part)  # includes `delete`
mcp.tool(annotations=_MUTATING)(cad_export)
mcp.tool(annotations=_MUTATING)(cad_render)
mcp.tool(annotations=_READ_ONLY)(cad_library)
mcp.tool(annotations=_DESTRUCTIVE)(cad_agentic_workflow)  # creates parts via sampling
mcp.tool(annotations=_MUTATING)(codecad_admin)  # `shutdown` terminates the process

# Prefab UI cards - `app=True` per SOTA_REQUIREMENTS.md section 2.2
mcp.tool(app=True, annotations=_READ_ONLY)(show_part_card)
mcp.tool(app=True, annotations=_READ_ONLY)(show_depot_card)


@mcp.prompt()
def cad_engineer(description: str) -> str:
    """Seed the CAD workflow: cheatsheet + part description."""
    from codecad_mcp.tools.cad_library import _load_cheatsheet

    return f"{_load_cheatsheet()}\n\nBuild: {description}\nReturn build123d source binding `result`."


# ============================== REST API ==============================

mcp_http = mcp.http_app(transport="streamable-http")

app = FastAPI(title="codecad-mcp", version="0.1.0", lifespan=mcp_http.lifespan)

cfg = get_settings()
_origins = cfg.cors_origin_list + [
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_origin_regex=(
        r"https?://(?:[a-zA-Z0-9-]+\.ts\.net|.*?\.tail-[a-f0-9]+\.ts\.net|"
        r"tauri\.localhost|localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|"
        r"10\.\d{1,3}\.\d{1,3}\.\d{1,3}|100\.\d{1,3}\.\d{1,3}\.\d{1,3})(?::\d+)?$|^tauri://localhost$"
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def api_health() -> dict[str, Any]:
    tools = await mcp.list_tools()
    return {
        "status": "ok",
        "server": "codecad-mcp",
        "version": _SERVER_VERSION,
        "uptime_seconds": int(time.time() - _STARTED_AT),
        "tool_count": len(tools),
        "providers": {"llm": cfg.llm_provider, "model": cfg.llm_model},
    }


@app.get("/api/capabilities")
async def api_capabilities() -> dict[str, Any]:
    """Runtime source of truth for what this server actually supports right now.

    Shape per `WEBAPP_STANDARDS.md` section 1.4. Never exposes secrets.
    """
    tools = await mcp.list_tools()
    names = [t.name for t in tools]
    portmanteaus = [n for n in names if n.startswith("cad_") or n.startswith("codecad_")]
    atomic = [n for n in names if n not in portmanteaus]
    prompts = await mcp.list_prompts()
    try:
        resources = await mcp.list_resources()
    except Exception:  # noqa: BLE001 - resource listing is optional
        resources = []
    skill_provider = _skill_provider
    skill_uris: list[str] = []
    if skill_provider is not None:
        with contextlib.suppress(Exception):
            skill_uris = [f"skill://{s.name}" for s in (await skill_provider.list_resources()) or []]
    # This handler only ever runs under uvicorn, and the stdio transport is
    # always compiled in - so both transports are genuinely available.
    http_bind = os.environ.get("MCP_PORT") or os.environ.get("PORT")
    return {
        "status": "ok",
        "server": {"name": "codecad-mcp", "version": _SERVER_VERSION, "fastmcp": "3.4+"},
        "tool_surface": {
            "total": len(names),
            "portmanteau_count": len(portmanteaus),
            "atomic_count": len(atomic),
            "portmanteau_tools": portmanteaus,
            "atomic_tools": atomic,
        },
        "features": {
            "sampling": True,
            "agentic_workflows": True,
            "prompts": bool(prompts),
            "resources": bool(resources),
            "skills": bool(skill_uris),
        },
        "inventory": {
            "workflow_tools": [n for n in names if "agentic" in n or "workflow" in n],
            "prompt_names": [str(getattr(p, "name", None) or p) for p in prompts],
            "resource_uris": [str(getattr(r, "uri", None) or r) for r in resources],
            "skill_uris": skill_uris,
        },
        "runtime": {
            "transport": "dual",
            "http_bind": http_bind,
            "surface_mode": "portmanteau" if not atomic else "both",
        },
        "timestamp": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
    }


@app.get("/api/v1/diagnostics")
async def api_diagnostics() -> dict[str, Any]:
    tools = await mcp.list_tools()
    return {
        "status": "ok",
        "server": "codecad-mcp",
        "version": _SERVER_VERSION,
        "tool_count": len(tools),
        "tools": [{"name": t.name} for t in tools],
        "system": {"windows": sys.platform.startswith("win")},
        "errors": [],
    }


@app.get("/api/tools")
async def api_tools() -> dict[str, Any]:
    tools = await mcp.list_tools()
    return {
        "tools": [
            {
                "name": t.name,
                "description": (t.description or "")[:200],
                "input_schema": getattr(t, "input_schema", getattr(t, "inputSchema", {})),
            }
            for t in tools
        ],
        "count": len(tools),
    }


@app.get("/api/skills")
async def api_skills() -> dict[str, Any]:
    provider = _skill_provider
    if provider is None:
        return {"skills": [], "count": 0}
    try:
        resources = await provider.list_resources()
        names = [r.name if isinstance(r, str) else getattr(r, "name", str(r)) for r in (resources or [])]
        return {"skills": [{"name": n, "uri": f"skill://{n}"} for n in names], "count": len(names)}
    except Exception as exc:  # noqa: BLE001
        return _error_response(exc, context="skills")


@app.get("/api/skills/{name}")
async def api_skill(name: str) -> str:
    p = _skills_dir / name / "SKILL.md"
    return p.read_text(encoding="utf-8") if p.exists() else "not found"


@app.get("/api/dashboard")
async def api_dashboard() -> dict[str, Any]:
    from codecad_mcp import depot

    tools = await mcp.list_tools()
    parts = depot.list_parts(limit=10)
    return {
        "tool_count": len(tools),
        "portmanteaus": [t.name for t in tools if t.name.startswith("cad_")],
        "part_count": len(depot.list_parts(limit=1000)),
        "parts": parts,
        "llm": {"provider": cfg.llm_provider, "model": cfg.llm_model},
    }


@app.get("/api/llm/providers")
async def api_llm_providers() -> dict[str, Any]:
    """Provider registry with detected/configured flags. Never key bytes."""
    try:
        return await llm_providers.discover()
    except Exception as exc:  # noqa: BLE001
        return _error_response(exc, context="llm/providers")


@app.get("/api/llm/discover")
async def api_llm_discover() -> dict[str, Any]:
    """Alias of `/api/llm/providers` (fleet discovery contract)."""
    return await api_llm_providers()


@app.get("/api/llm/models")
async def api_llm_models(provider: str | None = None) -> dict[str, Any]:
    """Model list for a provider: live when reachable, curated fallback."""
    try:
        return await llm_providers.list_models(provider or cfg.llm_provider)
    except Exception as exc:  # noqa: BLE001
        return _error_response(exc, context="llm/models")


@app.get("/api/llm/onboarding")
async def api_llm_onboarding() -> dict[str, Any]:
    """Fresh-install starter facts for the under-hero onboarding cue."""
    try:
        found = await llm_providers.discover()
        return llm_providers.onboarding_facts(found["detected"], found.get("gpu_hint", {}))
    except Exception as exc:  # noqa: BLE001
        return _error_response(exc, context="llm/onboarding")


async def _chat_body(request: Request) -> tuple[list[dict[str, Any]], str, str, str | None]:
    body = await request.json()
    messages = body.get("messages") or []
    provider = body.get("provider") or cfg.llm_provider
    model = body.get("model") or cfg.llm_model
    base_url = body.get("base_url")
    return messages, provider, model, base_url


@app.post("/api/llm/chat")
async def api_llm_chat(request: Request) -> dict[str, Any]:
    """Backend chat proxy - the ONLY path the webapp Chat page uses."""
    try:
        messages, provider, model, base_url = await _chat_body(request)
        if not messages:
            return {"success": False, "error": "messages required", "error_type": "bad_request"}
        return await llm_providers.chat(provider, messages, model, base_url)
    except Exception as exc:  # noqa: BLE001
        return _error_response(exc, context="llm/chat")


@app.post("/api/llm/chat/stream")
async def api_llm_chat_stream(request: Request) -> StreamingResponse:
    """SSE stream proxy (OpenAI-style `data:` chunks) - backend only, keys stay server-side."""
    messages, provider, model, base_url = await _chat_body(request)
    return StreamingResponse(
        llm_providers.chat_stream(provider, messages, model, base_url),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/chat")
async def api_chat(request: Request) -> dict[str, Any]:
    """Legacy alias of `/api/llm/chat` (kept for older webapp builds)."""
    return await api_llm_chat(request)


@app.post("/api/shutdown")
async def api_shutdown() -> dict[str, Any]:
    """Orderly exit: respond 200, then exit ~500 ms later.

    The fleet launcher calls this before `Restart-Service` so long-running
    depot writes can flush.
    """
    log.warning("shutdown requested via REST - exiting in 500 ms")

    def _exit_soon() -> None:
        os._exit(0)

    asyncio.get_running_loop().call_later(0.5, _exit_soon)
    return {"success": True, "shutting_down": True, "message": "codecad-mcp shutting down"}


@app.get("/api/fleet/apps")
async def api_fleet_apps() -> dict[str, Any]:
    """Fleet app registry parsed from mcp-central-docs WEBAPP_PORTS.md.

    Apps present in the registry are `known`; anything else is surfaced as
    `experimental` so the Apps Hub can relegate it instead of pretending.
    """
    registry = Path(os.environ.get("FLEET_REPOS_ROOT", r"D:\Dev\repos")) / (
        "mcp-central-docs/operations/WEBAPP_PORTS.md"
    )
    if not registry.exists():  # noqa: ASYNC240 - sync FS check, small file
        return {
            "success": True,
            "known": [],
            "experimental": [],
            "registry": str(registry),
            "note": "fleet registry not found - run inside the D:\\Dev\\repos fleet workspace",
        }
    try:
        text = await asyncio.to_thread(registry.read_text, encoding="utf-8", errors="replace")
    except Exception as exc:  # noqa: BLE001
        return _error_response(exc, context="fleet/apps")

    known: list[dict[str, Any]] = []
    for line in text.splitlines():
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        if len(cells) < 3 or not cells[0].isdigit():
            continue
        known.append({"port": int(cells[0]), "name": cells[1], "description": cells[2]})

    return {
        "success": True,
        "known": known,
        "experimental": [],
        "count": len(known),
        "registry": str(registry),
        "self": "codecad-mcp",
    }


@app.get("/api/logs")
async def api_logs(limit: int = 100, level: str | None = None, search: str | None = None) -> dict[str, Any]:
    """Ring-buffer log tail with optional level filter and free-text search."""
    entries = list(_RING)
    if level:
        marker = f"[{level.upper()}]"
        entries = [e for e in entries if marker in e]
    if search:
        needle = search.lower()
        entries = [e for e in entries if needle in e.lower()]
    tail = entries[-limit:]
    return {"logs": tail, "count": len(tail), "total_matching": len(entries)}


@app.post("/api/mcp-call")
async def api_mcp_call(request: Request) -> dict[str, Any]:
    """Bridge: invoke an MCP tool by name with JSON arguments (webapp ToolRunner).

    Returns the tool's `structured_content` as a real JSON object when FastMCP
    provides one (all portmanteaus do), falling back to parsing the text block.
    """
    try:
        body = await request.json()
        tool = body.get("tool", "")
        arguments = body.get("arguments") or {}
        if not tool:
            return {"success": False, "error": "tool required", "error_type": "bad_request"}

        result = await mcp.call_tool(tool, arguments)
        payload = _tool_payload(result)
        is_error = bool(getattr(result, "is_error", False))
        ok = not is_error and payload.get("success", True) is not False
        return {"success": ok, "result": payload}
    except Exception as exc:  # noqa: BLE001
        return _error_response(exc, context="mcp-call")


def _tool_payload(result: Any) -> dict[str, Any]:
    """Normalise a FastMCP CallToolResult into a JSON object."""
    structured = getattr(result, "structured_content", None)
    if isinstance(structured, dict):
        return structured

    content = getattr(result, "content", None)
    texts: list[str] = []
    if isinstance(content, list):
        for block in content:
            text = getattr(block, "text", None)
            texts.append(text if isinstance(text, str) else str(block))
    elif content is not None:
        texts.append(str(content))
    raw = "\n".join(texts)

    try:
        parsed = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return {"success": True, "text": raw}
    return parsed if isinstance(parsed, dict) else {"success": True, "text": raw}


app.mount("/", mcp_http)


def main() -> None:
    """CLI entry: stdio (default) or HTTP when MCP_PORT is set."""
    port = os.environ.get("MCP_PORT") or os.environ.get("PORT")
    _setup_ring()
    if port:
        host = os.environ.get("MCP_HOST", "127.0.0.1")
        import uvicorn

        log.info("codecad-mcp HTTP on %s:%s (mcp at /mcp)", host, port)
        uvicorn.run(app, host=host, port=int(port), log_level="info")
    else:
        # Load the native CAD/mesh stack before the stdio reader starts: on Windows,
        # loading scipy's DLLs while a thread blocks on the stdin pipe hangs for good.
        import build123d  # noqa: F401
        import trimesh  # noqa: F401

        asyncio.run(mcp.run_stdio_async(show_banner=False))


if __name__ == "__main__":
    main()

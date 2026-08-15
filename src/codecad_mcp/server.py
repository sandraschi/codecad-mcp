"""codecad-mcp server - FastMCP 3.4.4 + FastAPI REST, dual transport.

- stdio: `python -m codecad_mcp` (no MCP_PORT set)
- HTTP:  MCP_PORT set -> uvicorn with FastMCP streamable HTTP at /mcp
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
import sys
from collections import deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastmcp import FastMCP

from codecad_mcp.config import get_settings

log = logging.getLogger("codecad_mcp")

_RING: deque[str] = deque(maxlen=300)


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
async def mcp_lifespan(app: FastAPI):
    """FastMCP user lifespan (no heavy startup needed)."""
    yield


mcp = FastMCP("codecad-mcp", lifespan=mcp_lifespan)

# Skills provider - exposes skill://codecad-expert/SKILL.md
from fastmcp.server.providers import SkillsDirectoryProvider  # noqa: E402

_skills_dir = Path(__file__).parent / "skills"
if _skills_dir.exists():
    mcp._skill_provider = SkillsDirectoryProvider(_skills_dir)

# --- Portmanteau registration ---
from codecad_mcp.tools import (  # noqa: E402,F401
    cad_agentic_workflow,
    cad_export,
    cad_library,
    cad_part,
    cad_render,
)

for _tool_fn in (cad_part, cad_export, cad_render, cad_library, cad_agentic_workflow):
    mcp.add_tool(_tool_fn)

from codecad_mcp.tools.prefab_cards import show_depot_card, show_part_card  # noqa: E402,F401

mcp.add_tool(show_part_card)
mcp.add_tool(show_depot_card)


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
        "version": "0.1.0",
        "uptime_seconds": 0,
        "tool_count": len(tools),
        "providers": {"llm": cfg.llm_provider, "model": cfg.llm_model},
    }


@app.get("/api/v1/diagnostics")
async def api_diagnostics() -> dict[str, Any]:
    tools = await mcp.list_tools()
    return {
        "status": "ok",
        "server": "codecad-mcp",
        "version": "0.1.0",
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
    provider = getattr(mcp, "_skill_provider", None)
    if provider is None:
        return {"skills": [], "count": 0}
    try:
        resources = await provider.list_resources()
        names = [r.name if isinstance(r, str) else getattr(r, "name", str(r)) for r in (resources or [])]
        return {"skills": [{"name": n, "uri": f"skill://{n}"} for n in names], "count": len(names)}
    except Exception as exc:  # noqa: BLE001
        return {"skills": [], "count": 0, "error": str(exc)}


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
    results: dict[str, Any] = {}
    probes = [
        ("ollama", "http://127.0.0.1:11434/v1/models"),
        ("lmstudio", "http://127.0.0.1:1234/v1/models"),
    ]
    for name, url in probes:
        try:
            async with httpx.AsyncClient(timeout=3) as client:
                r = await client.get(url)
                results[name] = {"detected": r.status_code == 200, "base_url": url.rsplit("/v1", 1)[0]}
        except Exception:  # noqa: BLE001
            results[name] = {"detected": False, "base_url": url.rsplit("/v1", 1)[0]}
    results["selected"] = {"provider": cfg.llm_provider, "model": cfg.llm_model}
    return results


@app.post("/api/chat")
async def api_chat(request: Request) -> dict[str, Any]:
    body = await request.json()
    messages = body.get("messages") or []
    if not messages:
        return {"success": False, "error": "messages required"}
    try:
        async with httpx.AsyncClient(timeout=180) as client:
            if cfg.llm_provider == "ollama":
                base = cfg.llm_base_url.rstrip("/")
                api_base = base[: base.rfind("/v1")] if base.endswith("/v1") else base
                r = await client.post(
                    f"{api_base}/api/chat",
                    json={
                        "model": cfg.llm_model,
                        "messages": messages,
                        "stream": False,
                        "think": False,
                        "options": {"num_predict": 2048, "temperature": 0.3},
                    },
                )
                r.raise_for_status()
                data = r.json()
                content = (data.get("message") or {}).get("content") or ""
                return {"success": True, "content": content}
            r = await client.post(
                f"{cfg.llm_base_url}/chat/completions",
                json={"model": cfg.llm_model, "messages": messages, "max_tokens": 2048},
            )
            r.raise_for_status()
            return {"success": True, "content": r.json()["choices"][0]["message"]["content"]}
    except Exception as exc:
        return {"success": False, "error": str(exc), "error_type": type(exc).__name__}


@app.get("/api/logs")
async def api_logs(limit: int = 100) -> dict[str, Any]:
    entries = list(_RING)[-limit:]
    return {"logs": entries, "count": len(entries)}


@app.post("/api/mcp-call")
async def api_mcp_call(request: Request) -> dict[str, Any]:
    """Bridge: invoke an MCP tool by name with JSON arguments (webapp ToolRunner)."""
    body = await request.json()
    tool = body.get("tool", "")
    arguments = body.get("arguments") or {}
    if not tool:
        return {"success": False, "error": "tool required"}
    try:
        result = await mcp.call_tool(tool, arguments)
        content = getattr(result, "content", None)
        if isinstance(content, list):
            texts = [c.get("text", "") if isinstance(c, dict) else str(c) for c in content]
            return {"success": True, "result": "\n".join(texts)}
        return {"success": True, "result": str(content)}
    except Exception as exc:
        return {"success": False, "error": str(exc), "error_type": type(exc).__name__}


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
        asyncio.run(mcp.run_stdio_async(show_banner=False))


if __name__ == "__main__":
    main()

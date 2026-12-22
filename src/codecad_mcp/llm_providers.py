"""LLM provider registry, discovery, model listing, and chat proxy.

Contract: `WEBAPP_SOTA_STANDARDS.md` section VI (Local Intelligence Integration).

Rules enforced here:
- The webapp NEVER talks to a provider from the browser - every request goes
  through this backend proxy. Direct browser -> provider fetch breaks Tauri,
  leaks keys, and bypasses CORS handling.
- API keys live in environment variables only. They are never returned by any
  endpoint, never logged, and never written to the browser store.
- Local providers (Ollama, LM Studio, vLLM) are auto-detected on demand; a
  dead local engine degrades to `detected: false` instead of raising.
"""

from __future__ import annotations

import json
import logging
import os
from collections.abc import AsyncIterator
from typing import Any

import httpx

log = logging.getLogger("codecad_mcp.llm")

LOCAL_PROBE_TIMEOUT = 3.0
CHAT_TIMEOUT = 180.0
ANTHROPIC_VERSION = "2023-06-01"

PROVIDERS: tuple[dict[str, Any], ...] = (
    {
        "id": "ollama",
        "label": "Ollama (local, free)",
        "kind": "local",
        "base_url": os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434"),
        "chat_path": "/api/chat",
        "models_path": "/api/tags",
        "tag_style": "ollama",
        "key_env": None,
        "curated": [],
    },
    {
        "id": "lmstudio",
        "label": "LM Studio (local, free)",
        "kind": "local",
        "base_url": "http://127.0.0.1:1234",
        "chat_path": "/v1/chat/completions",
        "models_path": "/v1/models",
        "tag_style": "openai",
        "key_env": None,
        "curated": [],
    },
    {
        "id": "vllm",
        "label": "vLLM (local, free)",
        "kind": "local",
        "base_url": "http://127.0.0.1:8000",
        "chat_path": "/v1/chat/completions",
        "models_path": "/v1/models",
        "tag_style": "openai",
        "key_env": None,
        "curated": [],
    },
    {
        "id": "openai",
        "label": "OpenAI (cloud, paid)",
        "kind": "cloud",
        "base_url": "https://api.openai.com/v1",
        "chat_path": "/chat/completions",
        "models_path": "/models",
        "tag_style": "openai",
        "key_env": "OPENAI_API_KEY",
        "curated": ["gpt-4o-mini", "gpt-4o"],
    },
    {
        "id": "anthropic",
        "label": "Anthropic (cloud, paid)",
        "kind": "cloud",
        "base_url": "https://api.anthropic.com/v1",
        "chat_path": "/messages",
        "models_path": None,
        "tag_style": "anthropic",
        "key_env": "ANTHROPIC_API_KEY",
        "curated": ["claude-sonnet-4-5", "claude-haiku-4-5"],
    },
)


def provider_by_id(provider_id: str) -> dict[str, Any] | None:
    """Return the provider spec, or None when the id is unknown."""
    for spec in PROVIDERS:
        if spec["id"] == provider_id:
            return spec
    return None


def _configured(spec: dict[str, Any]) -> bool:
    """Cloud providers are configured when their key env var is set."""
    key_env = spec.get("key_env")
    if not key_env:
        return True
    return bool(os.environ.get(key_env))


async def _probe(spec: dict[str, Any]) -> dict[str, Any]:
    """Probe one provider. Local -> /models reachable; cloud -> key present."""
    info: dict[str, Any] = {
        "id": spec["id"],
        "label": spec["label"],
        "kind": spec["kind"],
        "base_url": spec["base_url"],
        "needs_key": bool(spec.get("key_env")),
        "key_env": spec.get("key_env"),
        "configured": _configured(spec),
        "detected": False,
    }
    if spec["kind"] == "cloud":
        info["detected"] = info["configured"]
        return info
    if not spec.get("models_path"):
        return info
    url = f"{spec['base_url'].rstrip('/')}{spec['models_path']}"
    try:
        async with httpx.AsyncClient(timeout=LOCAL_PROBE_TIMEOUT) as client:
            resp = await client.get(url)
        info["detected"] = resp.status_code == 200
    except Exception as exc:  # noqa: BLE001 - a dead local engine is not an error
        log.debug("provider %s probe failed: %s", spec["id"], exc)
        info["detected"] = False
    return info


async def discover() -> dict[str, Any]:
    """Probe every provider concurrently; return the public registry."""
    import asyncio

    results = await asyncio.gather(*(_probe(spec) for spec in PROVIDERS))
    return {
        "providers": list(results),
        "detected": [r["id"] for r in results if r["detected"]],
        "local_detected": [r["id"] for r in results if r["detected"] and r["kind"] == "local"],
        "gpu_hint": await asyncio.to_thread(_gpu_hint),
    }


def _gpu_hint() -> dict[str, Any]:
    """Best-effort GPU presence check (no driver query, no hard dependency)."""
    import shutil
    import subprocess

    if not shutil.which("nvidia-smi"):
        return {"detected": False, "vendor": None}
    try:
        out = subprocess.run(  # noqa: S603 - fixed argv, no shell
            ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            timeout=5,
        )
        name = (out.stdout or "").strip().splitlines()[0] if out.stdout.strip() else None
        return {"detected": bool(name), "vendor": name}
    except Exception as exc:  # noqa: BLE001
        log.debug("nvidia-smi probe failed: %s", exc)
        return {"detected": False, "vendor": None}


async def list_models(provider_id: str) -> dict[str, Any]:
    """Live model list when reachable, curated fallback otherwise."""
    spec = provider_by_id(provider_id)
    if spec is None:
        return {"models": [], "source": "unknown", "error": f"unknown provider {provider_id}"}

    if spec.get("models_path"):
        url = f"{spec['base_url'].rstrip('/')}{spec['models_path']}"
        headers = _auth_headers(spec)
        try:
            async with httpx.AsyncClient(timeout=LOCAL_PROBE_TIMEOUT) as client:
                resp = await client.get(url, headers=headers)
            if resp.status_code == 200:
                models = _parse_models(resp.json(), spec.get("tag_style", "openai"))
                if models:
                    return {"models": models, "source": "live"}
        except Exception as exc:  # noqa: BLE001
            log.debug("model list for %s failed: %s", provider_id, exc)

    return {"models": list(spec.get("curated") or []), "source": "curated"}


def _parse_models(payload: Any, tag_style: str) -> list[str]:
    if not isinstance(payload, dict):
        return []
    if tag_style == "ollama":
        return sorted(str(m.get("name")) for m in payload.get("models", []) if m.get("name"))
    return sorted(str(m.get("id")) for m in payload.get("data", []) if m.get("id"))


def _auth_headers(spec: dict[str, Any]) -> dict[str, str]:
    key_env = spec.get("key_env")
    if not key_env:
        return {}
    key = os.environ.get(key_env)
    if not key:
        return {}
    if spec["id"] == "anthropic":
        return {"x-api-key": key, "anthropic-version": ANTHROPIC_VERSION}
    return {"Authorization": f"Bearer {key}"}


def _resolve(
    spec: dict[str, Any],
    provider_id: str,
    base_url: str | None,
    model: str,
) -> tuple[str, dict[str, str], dict[str, Any]]:
    base = (base_url or spec["base_url"]).rstrip("/")
    url = f"{base}{spec['chat_path']}"
    headers = {"Content-Type": "application/json", **_auth_headers(spec)}
    if spec["id"] == "ollama":
        body: dict[str, Any] = {
            "model": model,
            "stream": False,
            "think": False,
            "options": {"num_predict": 2048, "temperature": 0.3},
        }
    elif spec["id"] == "anthropic":
        body = {"model": model, "max_tokens": 2048}
    else:
        body = {"model": model, "max_tokens": 2048}
    return url, headers, body


async def chat(
    provider_id: str,
    messages: list[dict[str, Any]],
    model: str,
    base_url: str | None = None,
) -> dict[str, Any]:
    """Non-streaming completion through the backend proxy."""
    spec = provider_by_id(provider_id)
    if spec is None:
        return {"success": False, "error": f"unknown provider {provider_id}", "error_type": "not_found"}
    url, headers, body = _resolve(spec, provider_id, base_url, model)
    if spec["id"] == "ollama":
        body["messages"] = messages
    elif spec["id"] == "anthropic":
        system = "\n".join(m["content"] for m in messages if m.get("role") == "system")
        body["system"] = system or None
        body["messages"] = [m for m in messages if m.get("role") != "system"]
    else:
        body["messages"] = messages

    try:
        async with httpx.AsyncClient(timeout=CHAT_TIMEOUT) as client:
            resp = await client.post(url, headers=headers, json=body)
        resp.raise_for_status()
        data = resp.json()
        if spec["id"] == "ollama":
            content = (data.get("message") or {}).get("content") or ""
        elif spec["id"] == "anthropic":
            blocks = data.get("content") or []
            content = "".join(b.get("text", "") for b in blocks if isinstance(b, dict))
        else:
            content = (data.get("choices") or [{}])[0].get("message", {}).get("content") or ""
        return {"success": True, "content": content, "provider": provider_id, "model": model}
    except Exception as exc:  # noqa: BLE001
        log.exception("chat proxy failed for provider %s", provider_id)
        return {"success": False, "error": str(exc), "error_type": type(exc).__name__}


async def chat_stream(
    provider_id: str,
    messages: list[dict[str, Any]],
    model: str,
    base_url: str | None = None,
) -> AsyncIterator[str]:
    """Yield OpenAI-style SSE `data:` chunks from the backend proxy."""
    spec = provider_by_id(provider_id)
    if spec is None:
        yield f"data: {json.dumps({'error': f'unknown provider {provider_id}'})}\n\n"
        yield "data: [DONE]\n\n"
        return

    url, headers, body = _resolve(spec, provider_id, base_url, model)
    body["stream"] = True
    if spec["id"] == "ollama":
        body["messages"] = messages
    elif spec["id"] == "anthropic":
        system = "\n".join(m["content"] for m in messages if m.get("role") == "system")
        body["system"] = system or None
        body["messages"] = [m for m in messages if m.get("role") != "system"]
    else:
        body["messages"] = messages

    try:
        async with (
            httpx.AsyncClient(timeout=CHAT_TIMEOUT) as client,
            client.stream("POST", url, headers=headers, json=body) as resp,
        ):
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line.strip():
                    continue
                if spec["id"] == "ollama":
                    try:
                        chunk = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    piece = (chunk.get("message") or {}).get("content") or ""
                    if piece:
                        yield f"data: {json.dumps({'delta': piece})}\n\n"
                elif line.startswith("data: "):
                    yield f"{line}\n\n"
    except Exception as exc:  # noqa: BLE001
        log.exception("stream proxy failed for provider %s", provider_id)
        yield f"data: {json.dumps({'error': str(exc)})}\n\n"
    yield "data: [DONE]\n\n"


def onboarding_facts(detected: list[str], gpu: dict[str, Any]) -> dict[str, Any]:
    """Fresh-install starter facts consumed by the under-hero onboarding cue."""
    local = [p for p in PROVIDERS if p["kind"] == "local"]
    if detected:
        recommended = "already-configured"
        message = f"Local engine detected: {', '.join(detected)}. Start modelling."
    else:
        recommended = "install-ollama"
        message = (
            "No local LLM detected. Chat and cad_agentic_workflow need one. "
            "Install Ollama (free, one command) and pull a model."
        )
    return {
        "success": True,
        "detected": detected,
        "recommended_path": recommended,
        "message": message,
        "local_engines": [{"id": p["id"], "label": p["label"], "base_url": p["base_url"]} for p in local],
        "cloud_engines": [
            {"id": p["id"], "label": p["label"], "key_env": p["key_env"]}
            for p in PROVIDERS
            if p["kind"] == "cloud"
        ],
        "install_hint": "winget install Ollama.Ollama   # then: ollama pull qwen2.5-coder:7b",
        "gpu": gpu,
    }

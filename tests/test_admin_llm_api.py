"""Admin tool, capabilities contract, LLM provider layer, and log filtering."""

import pytest

from codecad_mcp import llm_providers
from codecad_mcp.tools.admin import codecad_admin

# --- codecad_admin (help / status) -----------------------------------------


@pytest.mark.asyncio
async def test_admin_help_lists_every_tool():
    out = await codecad_admin(operation="help")
    assert out["success"] is True
    for tool in ("cad_part", "cad_export", "cad_render", "cad_library", "codecad_admin"):
        assert tool in out["help"]
    assert "result" in out["help"]


@pytest.mark.asyncio
async def test_admin_status_reports_no_secrets():
    out = await codecad_admin(operation="status")
    assert out["success"] is True
    assert out["server"]["name"] == "codecad-mcp"
    assert out["settings"]["exec_timeout_seconds"] == 60
    # status must never leak key material
    assert "key" not in str(out["settings"]).lower()


@pytest.mark.asyncio
async def test_admin_unknown_operation():
    out = await codecad_admin(operation="nope")  # type: ignore[arg-type]
    assert out["success"] is False
    assert out["error_type"] == "bad_operation"


# --- llm_providers unit surface ---------------------------------------------


def test_provider_registry_ids_are_stable():
    ids = [p["id"] for p in llm_providers.PROVIDERS]
    assert ids == ["ollama", "lmstudio", "vllm", "openai", "anthropic"]
    assert llm_providers.provider_by_id("ollama") is not None
    assert llm_providers.provider_by_id("nope") is None


def test_parse_models_ollama_and_openai_shapes():
    assert llm_providers._parse_models({"models": [{"name": "llama3"}, {"name": "qwen2"}]}, "ollama") == [
        "llama3",
        "qwen2",
    ]
    assert llm_providers._parse_models({"data": [{"id": "gpt-4o"}]}, "openai") == ["gpt-4o"]
    assert llm_providers._parse_models({"unexpected": True}, "openai") == []


def test_cloud_provider_configured_flag_follows_env(monkeypatch):
    spec = llm_providers.provider_by_id("openai")
    assert spec is not None
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    assert llm_providers._configured(spec) is False
    monkeypatch.setenv("OPENAI_API_KEY", "test-key-not-real")
    assert llm_providers._configured(spec) is True


def test_auth_headers_never_emitted_without_key(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    spec = llm_providers.provider_by_id("openai")
    assert spec is not None
    assert llm_providers._auth_headers(spec) == {}


@pytest.mark.asyncio
async def test_unknown_provider_chat_is_not_found():
    out = await llm_providers.chat("does-not-exist", [{"role": "user", "content": "hi"}], "m")
    assert out["success"] is False
    assert out["error_type"] == "not_found"


@pytest.mark.asyncio
async def test_unknown_provider_models_is_honest():
    out = await llm_providers.list_models("does-not-exist")
    assert out["models"] == []
    assert out["source"] == "unknown"


@pytest.mark.asyncio
async def test_onboarding_facts_offers_a_starter_path_without_detection():
    out = llm_providers.onboarding_facts([], {"detected": False, "vendor": None})
    assert out["success"] is True
    assert out["recommended_path"] == "install-ollama"
    assert any(e["id"] == "ollama" for e in out["local_engines"])


@pytest.mark.asyncio
async def test_onboarding_facts_short_circuits_when_detected():
    out = llm_providers.onboarding_facts(["ollama"], {"detected": True, "vendor": "RTX 4090"})
    assert out["recommended_path"] == "already-configured"


@pytest.mark.asyncio
async def test_discover_degrades_when_no_local_engine_running():
    """No engine on this box -> detected empty, no exception."""
    out = await llm_providers.discover()
    assert isinstance(out["providers"], list)
    assert len(out["providers"]) == len(llm_providers.PROVIDERS)
    assert isinstance(out["detected"], list)


# --- REST contract ----------------------------------------------------------


def _client():
    from fastapi.testclient import TestClient

    from codecad_mcp.server import app

    return TestClient(app)


def test_capabilities_endpoint_matches_standard_shape():
    with _client() as client:
        r = client.get("/api/capabilities")
        assert r.status_code == 200
        body = r.json()

    assert body["status"] == "ok"
    assert set(body["server"]) >= {"name", "version", "fastmcp"}
    surface = body["tool_surface"]
    assert set(surface) >= {
        "total",
        "portmanteau_count",
        "atomic_count",
        "portmanteau_tools",
        "atomic_tools",
    }
    assert surface["total"] == len(surface["portmanteau_tools"]) + len(surface["atomic_tools"])
    assert "codecad_admin" in surface["portmanteau_tools"]
    assert set(body["features"]) >= {"sampling", "agentic_workflows", "prompts", "resources", "skills"}
    assert set(body["inventory"]) >= {"workflow_tools", "prompt_names", "resource_uris", "skill_uris"}
    assert body["runtime"]["transport"] == "dual"
    assert body["timestamp"].endswith("Z")
    # no secrets in a GET response
    assert "api_key" not in r.text.lower()


def test_capabilities_reports_skills_and_prompts():
    with _client() as client:
        body = client.get("/api/capabilities").json()
    assert body["features"]["skills"] is True
    assert any("codecad-expert" in u for u in body["inventory"]["skill_uris"])
    assert body["features"]["prompts"] is True


def test_llm_discover_and_providers_agree():
    with _client() as client:
        a = client.get("/api/llm/providers").json()
        b = client.get("/api/llm/discover").json()
    assert [p["id"] for p in a["providers"]] == [p["id"] for p in b["providers"]]
    # never expose key bytes
    for p in a["providers"]:
        assert "api_key" not in p
        assert p["needs_key"] is (p["key_env"] is not None)


def test_llm_models_falls_back_to_curated():
    with _client() as client:
        body = client.get("/api/llm/models", params={"provider": "anthropic"}).json()
    assert body["source"] in {"live", "curated"}
    assert isinstance(body["models"], list)


def test_llm_models_unknown_provider():
    with _client() as client:
        body = client.get("/api/llm/models", params={"provider": "nope"}).json()
    assert body["source"] == "unknown"


def test_llm_onboarding_returns_starter_path():
    with _client() as client:
        body = client.get("/api/llm/onboarding").json()
    assert body["success"] is True
    assert body["recommended_path"] in {"install-ollama", "already-configured"}
    assert body["install_hint"]


def test_llm_chat_requires_messages():
    with _client() as client:
        body = client.post("/api/llm/chat", json={"messages": []}).json()
    assert body["success"] is False
    assert body["error_type"] == "bad_request"


def test_llm_chat_unknown_provider_is_honest():
    with _client() as client:
        body = client.post(
            "/api/llm/chat",
            json={"provider": "nope", "model": "m", "messages": [{"role": "user", "content": "hi"}]},
        ).json()
    assert body["success"] is False
    assert body["error_type"] == "not_found"


def test_legacy_chat_alias_still_works():
    with _client() as client:
        body = client.post("/api/chat", json={"provider": "nope", "messages": []}).json()
    assert body["success"] is False


def test_mcp_call_requires_tool_name():
    with _client() as client:
        body = client.post("/api/mcp-call", json={}).json()
    assert body["success"] is False
    assert body["error_type"] == "bad_request"


def test_mcp_call_invokes_admin_help():
    with _client() as client:
        body = client.post(
            "/api/mcp-call", json={"tool": "codecad_admin", "arguments": {"operation": "help"}}
        ).json()
    assert body["success"] is True
    # `result` must be a JSON object (structured_content), not a str(TextContent) repr.
    assert isinstance(body["result"], dict), body
    assert "cad_part" in body["result"]["help"]


def test_mcp_call_returns_structured_part_records():
    with _client() as client:
        body = client.post(
            "/api/mcp-call", json={"tool": "cad_part", "arguments": {"operation": "list"}}
        ).json()
    assert body["success"] is True
    assert isinstance(body["result"], dict)
    assert "parts" in body["result"]
    assert body["result"]["success"] is True


def test_logs_endpoint_filters_by_search_and_level():
    with _client() as client:
        all_logs = client.get("/api/logs", params={"limit": 50}).json()
        assert "total_matching" in all_logs
        filtered = client.get("/api/logs", params={"limit": 50, "search": "no-such-token-xyz"}).json()
    assert filtered["count"] == 0
    assert filtered["logs"] == []

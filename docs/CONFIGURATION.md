# Configuration

All settings come from env vars or `.env` (see `.env.example`). No secrets are
required for the core product.

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `CODECAD_BACKEND_PORT` | `11082` | Backend (REST + MCP HTTP) |
| `CODECAD_FRONTEND_PORT` | `11083` | Frontend Vite port |
| `CODECAD_PARTS_DIR` | `parts` | Part depot (source + STEP + SQLite; gitignored) |
| `CODECAD_EXPORTS_DIR` | `exports` | Export outputs (gitignored) |
| `CODECAD_EXEC_TIMEOUT_SECONDS` | `60` | Hard wall-clock budget for one part compile |
| `LLM_PROVIDER` | `ollama` | `ollama` \| `lmstudio` \| `vllm` \| `openai` \| `anthropic` |
| `LLM_BASE_URL` | `http://127.0.0.1:11434/v1` | Provider endpoint |
| `LLM_MODEL` | `muse-glimmer-131k:latest` | Model id. Blank falls back to the default |
| `CODECAD_CORS_ORIGINS` | `localhost:11083` | Extra CORS origins (Tauri + Tailscale + LAN are always allowed) |
| `MCP_PORT` | unset | Set → HTTP transport. Unset → stdio |
| `MCP_HOST` | `127.0.0.1` | HTTP bind address |

**Optional cloud keys** (leave unset to stay fully local): `OPENAI_API_KEY`,
`ANTHROPIC_API_KEY`. Keys are read server-side only — they are never returned by
any endpoint, never logged, and never sent to the browser.

A blank value (e.g. `LLM_MODEL=`) is treated as "unset" and falls back to the
default, so a copied `.env` cannot accidentally blank the model.

## Ports

| Port | Service | Registered in |
|------|---------|---------------|
| 11082 | Backend — REST `/api/*` + MCP HTTP `/mcp` | `mcp-central-docs/operations/WEBAPP_PORTS.md` |
| 11083 | Frontend — Vite dev server | same |

## MCP registration

**stdio** (default, for Claude Desktop / Cursor):

```json
{
  "mcpServers": {
    "codecad": {
      "command": "uv",
      "args": ["run", "python", "-m", "codecad_mcp"],
      "cwd": "D:\\Dev\\repos\\codecad-mcp"
    }
  }
}
```

**HTTP** (for the webapp and remote clients): set `MCP_PORT=11082`, then the MCP
streamable-HTTP endpoint is served at `http://127.0.0.1:11082/mcp` alongside the
REST API.

## REST endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /api/health` | Liveness, uptime, tool count, selected provider |
| `GET /api/capabilities` | Runtime truth: tool_surface, features, inventory |
| `GET /api/v1/diagnostics` | Tool list, system info, errors |
| `GET /api/tools` | Tool names, descriptions, input schemas |
| `GET /api/skills`, `GET /api/skills/{name}` | Skill documents |
| `GET /api/dashboard` | Tool count, depot parts, LLM selection |
| `GET /api/llm/providers`, `GET /api/llm/discover` | Provider registry (never key bytes) |
| `GET /api/llm/models?provider=` | Live model list with curated fallback |
| `GET /api/llm/onboarding` | Fresh-install starter facts |
| `POST /api/llm/chat`, `POST /api/llm/chat/stream` | Chat proxy (SSE). The only chat path |
| `POST /api/chat` | Legacy alias of `/api/llm/chat` |
| `GET /api/logs?limit=&level=&search=` | Ring-buffer log tail |
| `GET /api/fleet/apps` | Fleet registry parsed from mcp-central-docs |
| `POST /api/mcp-call` | Tool bridge used by the webapp ToolRunner |
| `POST /api/shutdown` | Orderly exit (responds first, exits ~500 ms later) |

FastAPI auto-docs are at `/docs` and `/redoc`.

## LLM providers

Local engines are probed on demand with a 3s timeout; a dead engine degrades to
`detected: false` instead of raising.

| id | Kind | Endpoint | Key env |
|----|------|----------|---------|
| `ollama` | local | `127.0.0.1:11434` | — |
| `lmstudio` | local | `127.0.0.1:1234` | — |
| `vllm` | local | `127.0.0.1:8000` | — |
| `openai` | cloud | `api.openai.com/v1` | `OPENAI_API_KEY` |
| `anthropic` | cloud | `api.anthropic.com/v1` | `ANTHROPIC_API_KEY` |

The webapp stores the active selection in `localStorage` under `llm_provider` and
`llm_model`. Keys are never stored client-side.

## Execution isolation

Part source is compiled by `python -I -m codecad_mcp.runner <src> <outdir>`:

- AST import allowlist — `build123d`, `math`, `numpy` only
- jailed working directory under `parts/_pending/<id>/`
- hard 60s timeout (`CODECAD_EXEC_TIMEOUT_SECONDS`)
- source must bind the finished object to `result`

Scratch dirs are removed after every run, success or failure.

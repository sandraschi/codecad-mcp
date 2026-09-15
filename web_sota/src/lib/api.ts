const BE = "";

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${BE}${path}`, init);
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

export interface Health {
  status: string;
  server: string;
  version: string;
  uptime_seconds: number;
  tool_count: number;
  providers: { llm: string; model: string };
}

export interface ToolInfo {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface PartRecord {
  id: string;
  name: string;
  version: number;
  volume_cm3: number;
  watertight: boolean;
  mass_g: number;
}

export interface Dashboard {
  tool_count: number;
  portmanteaus: string[];
  part_count: number;
  parts: PartRecord[];
  llm: { provider: string; model: string };
}

export interface Capabilities {
  status: string;
  server: { name: string; version: string; fastmcp: string };
  tool_surface: {
    total: number;
    portmanteau_count: number;
    atomic_count: number;
    portmanteau_tools: string[];
    atomic_tools: string[];
  };
  features: {
    sampling: boolean;
    agentic_workflows: boolean;
    prompts: boolean;
    resources: boolean;
    skills: boolean;
  };
  inventory: {
    workflow_tools: string[];
    prompt_names: string[];
    resource_uris: string[];
    skill_uris: string[];
  };
  runtime: { transport: string; surface_mode: string };
  timestamp: string;
}

export interface LlmProvider {
  id: string;
  label: string;
  kind: "local" | "cloud";
  base_url: string;
  needs_key: boolean;
  key_env: string | null;
  configured: boolean;
  detected: boolean;
}

export interface LlmDiscovery {
  providers: LlmProvider[];
  detected: string[];
  local_detected: string[];
  gpu_hint: { detected: boolean; vendor: string | null };
}

export interface LlmOnboarding {
  success: boolean;
  detected: string[];
  recommended_path: string;
  message: string;
  local_engines: { id: string; label: string; base_url: string }[];
  cloud_engines: { id: string; label: string; key_env: string | null }[];
  install_hint: string;
  gpu: { detected: boolean; vendor: string | null };
}

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  ts?: string;
}

export interface SkillInfo {
  name: string;
  uri: string;
}

export const api = {
  health: () => json<Health>("/api/health"),
  capabilities: () => json<Capabilities>("/api/capabilities"),
  dashboard: () => json<Dashboard>("/api/dashboard"),
  tools: () => json<{ tools: ToolInfo[]; count: number }>("/api/tools"),
  diagnostics: () => json<Record<string, unknown>>("/api/v1/diagnostics"),
  skills: () => json<{ skills: SkillInfo[]; count: number }>("/api/skills"),
  skill: (name: string) =>
    fetch(`${BE}/api/skills/${encodeURIComponent(name)}`).then((r) => r.text()),
  providers: () => json<LlmDiscovery>("/api/llm/providers"),
  discover: () => json<LlmDiscovery>("/api/llm/discover"),
  models: (provider: string) =>
    json<{ models: string[]; source: string }>(
      `/api/llm/models?provider=${encodeURIComponent(provider)}`,
    ),
  onboarding: () => json<LlmOnboarding>("/api/llm/onboarding"),
  logs: (limit = 200, level = "", search = "") => {
    const q = new URLSearchParams({ limit: String(limit) });
    if (level) q.set("level", level);
    if (search) q.set("search", search);
    return json<{ logs: string[]; count: number; total_matching: number }>(
      `/api/logs?${q.toString()}`,
    );
  },
  chat: (messages: ChatMessage[], provider?: string, model?: string) =>
    json<{ success: boolean; content?: string; error?: string }>(
      "/api/llm/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages, provider, model }),
      },
    ),
  mcpCall: (tool: string, args: Record<string, unknown>) =>
    json<{ success: boolean; result?: unknown; error?: string }>(
      "/api/mcp-call",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool, arguments: args }),
      },
    ),
};

/**
 * SSE chat through the backend proxy. Keys never reach the browser: the
 * backend resolves the provider credential server-side.
 */
export async function streamChat(
  messages: ChatMessage[],
  opts: {
    provider?: string;
    model?: string;
    onDelta: (text: string) => void;
    signal?: AbortSignal;
  },
): Promise<void> {
  const resp = await fetch(`${BE}/api/llm/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages,
      provider: opts.provider,
      model: opts.model,
    }),
    signal: opts.signal,
  });
  if (!resp.ok || !resp.body)
    throw new Error(`chat/stream: HTTP ${resp.status}`);

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const payload = line.slice(6).trim();
      if (payload === "[DONE]") return;
      try {
        const chunk = JSON.parse(payload) as {
          delta?: string;
          error?: string;
          choices?: { delta?: { content?: string } }[];
        };
        if (chunk.error) throw new Error(chunk.error);
        const text = chunk.delta ?? chunk.choices?.[0]?.delta?.content ?? "";
        if (text) opts.onDelta(text);
      } catch (err) {
        if (err instanceof SyntaxError) continue;
        throw err;
      }
    }
  }
}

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

export const api = {
  health: () => json<Health>("/api/health"),
  dashboard: () => json<Dashboard>("/api/dashboard"),
  tools: () => json<{ tools: ToolInfo[]; count: number }>("/api/tools"),
  skills: () => json<{ skills: { name: string; uri: string }[]; count: number }>("/api/skills"),
  skill: (name: string) => fetch(`/api/skills/${name}`).then((r) => r.text()),
  providers: () => json<Record<string, unknown>>("/api/llm/providers"),
  logs: (limit = 200) => json<{ logs: string[]; count: number }>(`/api/logs?limit=${limit}`),
  chat: (messages: { role: string; content: string }[]) =>
    json<{ success: boolean; content?: string; error?: string }>("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
    }),
  mcpCall: (tool: string, args: Record<string, unknown>) =>
    json<{ success: boolean; result?: unknown; error?: string }>("/api/mcp-call", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tool, arguments: args }),
    }),
};

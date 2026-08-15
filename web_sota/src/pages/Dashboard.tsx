import { useEffect, useState } from "react";
import { Box } from "lucide-react";
import { api, type Dashboard as Dash } from "../lib/api";

export default function Dashboard() {
  const [dash, setDash] = useState<Dash | null>(null);
  const [health, setHealth] = useState<string>("Connecting...");

  useEffect(() => {
    api
      .dashboard()
      .then(setDash)
      .catch(() => setDash(null));
    api
      .health()
      .then((h) => setHealth(`${h.server} v${h.version}`))
      .catch(() => setHealth("offline"));
  }, []);

  return (
    <div className="p-8" data-testid="dashboard">
      <div className="mb-8 rounded-xl border border-amber-500/30 bg-gradient-to-r from-zinc-900 to-amber-950/20 p-6">
        <div className="flex items-center gap-3">
          <Box className="h-8 w-8 text-amber-400" />
          <h1 className="text-2xl font-bold">CodeCAD — Parametric CAD as Code</h1>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Mechanical parts are Python source (build123d). Write, compile, validate,
          and export STEP — no CAD GUI. Subprocess-isolated execution with an
          import allowlist.
        </p>
        <button
          data-testid="onboarding-cue"
          onClick={() => (window.location.href = "/help")}
          className="mt-4 rounded bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          First time? Read the Onboarding guide
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi label="Tools" value={dash ? String(dash.tool_count) : "…"} testid="kpi-tools" />
        <Kpi label="Parts in depot" value={dash ? String(dash.part_count) : "…"} testid="kpi-parts" />
        <Kpi label="LLM Provider" value={dash ? dash.llm.provider : "…"} testid="kpi-llm" />
        <Kpi label="Server" value={health} testid="kpi-server" />
      </div>

      <div className="mt-8 rounded-lg border border-zinc-800 p-4">
        <h2 className="mb-2 text-sm font-semibold text-zinc-300">Recent parts</h2>
        {(dash?.parts ?? []).length === 0 && (
          <p className="text-sm text-zinc-500">No parts yet — visit Create and paste build123d source.</p>
        )}
        <div className="space-y-1">
          {(dash?.parts ?? []).map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded bg-zinc-800/50 px-3 py-1.5 text-sm">
              <span className="font-mono text-xs text-amber-400">{p.id}</span>
              <span>{p.name}</span>
              <span className="text-xs text-zinc-400">
                v{p.version} · {p.volume_cm3} cm3 · {p.watertight ? "watertight" : "open"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, testid }: { label: string; value: string; testid: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4" data-testid={testid}>
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 text-xl font-semibold">{value}</div>
    </div>
  );
}

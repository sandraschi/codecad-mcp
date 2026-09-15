import { Box, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, type Capabilities, type Dashboard as Dash } from "../lib/api";
import { useLLMStore } from "../store/llm";

/**
 * MOCK-until-onboarded: while the backend has not answered, the dashboard shows
 * sample KPIs clearly badged MOCK. Real values replace them the moment
 * `/api/capabilities` succeeds (see ONBOARDING_STANDARD.md).
 */
const MOCK = {
  tools: "6",
  parts: "3",
  llm: "ollama",
  server: "codecad-mcp v0.1.0",
  parts_rows: [
    {
      id: "mock0001",
      name: "Joe Mocky bracket",
      version: 2,
      volume_cm3: 12.5,
      watertight: true,
      mass_g: 12.5,
    },
    {
      id: "mock0002",
      name: "Sandra Mockinger plate",
      version: 1,
      volume_cm3: 40.0,
      watertight: true,
      mass_g: 40.0,
    },
    {
      id: "mock0003",
      name: "mock spacer",
      version: 1,
      volume_cm3: 3.2,
      watertight: false,
      mass_g: 3.2,
    },
  ],
};

export default function Dashboard() {
  const [dash, setDash] = useState<Dash | null>(null);
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [health, setHealth] = useState("Connecting...");
  const [onboarded, setOnboarded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const store = useLLMStore();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const c = await api.capabilities();
      setCaps(c);
      setOnboarded(true);
      const [d, h] = await Promise.all([api.dashboard(), api.health()]);
      setDash(d);
      setHealth(`${h.server} v${h.version} - uptime ${h.uptime_seconds}s`);
    } catch (err) {
      setError(String(err));
      setOnboarded(false);
      setDash(null);
      setCaps(null);
      setHealth("offline");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const mock = !onboarded;
  const rows = mock ? MOCK.parts_rows : (dash?.parts ?? []);

  return (
    <div className="p-8" data-testid="dashboard">
      <div className="mb-8 rounded-xl border border-amber-500/30 bg-gradient-to-r from-zinc-900 to-amber-950/20 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Box className="h-8 w-8 text-amber-400" />
          <h1 className="text-2xl font-bold">
            CodeCAD - Parametric CAD as Code
          </h1>
          {mock && (
            <span
              data-testid="mock-badge"
              className="rounded bg-amber-500/20 px-2 py-0.5 text-sm font-semibold text-amber-300"
            >
              MOCK DATA
            </span>
          )}
        </div>
        <p className="mt-2 max-w-3xl text-sm text-zinc-200">
          Mechanical parts are Python source (build123d). Write, compile,
          validate, and export STEP - no CAD GUI. Execution is subprocess-
          isolated with an AST import allowlist.
        </p>
        <div className="mt-4 rounded-lg border border-zinc-700/60 bg-zinc-950/40 p-3">
          <h2 className="text-sm font-semibold text-amber-400">
            What is this, in one line
          </h2>
          <p className="mt-1 text-sm text-zinc-200">
            Send Python that describes a 3D part; get back a manufacturable STEP
            file. That is the whole product.
          </p>
          <pre className="mt-2 overflow-x-auto rounded bg-zinc-950 p-2 font-mono text-sm text-zinc-200">
            {
              "from build123d import *\nresult = Box(60, 40, 5) - Pos(20, 10, 0) * Cylinder(2, 10)"
            }
          </pre>
          <p className="mt-2 text-sm text-zinc-300">
            <strong className="text-zinc-200">Create</strong> runs that source
            in an isolated subprocess.{" "}
            <strong className="text-zinc-200">Parts</strong> holds everything
            you have made. <strong className="text-zinc-200">Export</strong>{" "}
            writes STEP/STL/3MF/DXF/GLTF.{" "}
            <strong className="text-zinc-200">Help</strong> explains build123d
            itself.
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href="/help"
            data-testid="onboarding-cue"
            className="rounded bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            First time? Read the Onboarding guide
          </a>
          <a
            href="/create"
            className="rounded bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
          >
            Create your first part
          </a>
          <button
            type="button"
            data-testid="dashboard-refresh"
            onClick={() => void load()}
            className="flex items-center gap-1 rounded bg-zinc-800 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-700"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          data-testid="dashboard-error"
          className="mb-6 flex items-center justify-between rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
        >
          <span>
            Backend unreachable ({error}). Showing sample data until it answers.
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded bg-red-900/60 px-2 py-0.5 hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi
          label="CAD tools available"
          value={
            loading
              ? "..."
              : mock
                ? MOCK.tools
                : String(caps?.tool_surface.total ?? 0)
          }
          testid="kpi-tools"
          mock={mock}
        />
        <Kpi
          label="Parts you have built"
          value={
            loading ? "..." : mock ? MOCK.parts : String(dash?.part_count ?? 0)
          }
          testid="kpi-parts"
          mock={mock}
        />
        <Kpi
          label="AI assistant"
          value={
            loading
              ? "..."
              : mock
                ? MOCK.llm
                : store.detected.length
                  ? store.provider
                  : "none - optional"
          }
          testid="kpi-llm"
          mock={mock}
        />
        <Kpi
          label="Engine status"
          value={loading ? "..." : mock ? MOCK.server : health}
          testid="kpi-server"
          mock={mock}
        />
      </div>

      {!mock && caps && (
        <div
          className="mt-6 grid gap-2 sm:grid-cols-3"
          data-testid="dashboard-features"
        >
          <Feature label="Sampling" on={caps.features.sampling} />
          <Feature
            label="Agentic workflows"
            on={caps.features.agentic_workflows}
          />
          <Feature label="Skills" on={caps.features.skills} />
          <Feature label="Prompts" on={caps.features.prompts} />
          <Feature label="Resources" on={caps.features.resources} />
          <Feature label="Transport" on text={caps.runtime.transport} />
        </div>
      )}

      <div className="mt-8 rounded-lg border border-zinc-800 p-4">
        <div className="mb-2 flex items-center gap-2">
          <h2 className="text-sm font-semibold text-zinc-200">Recent parts</h2>
          {mock && (
            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-sm text-amber-300">
              MOCK
            </span>
          )}
        </div>
        {rows.length === 0 && (
          <p className="text-sm text-zinc-300" data-testid="dashboard-empty">
            No parts yet - visit Create and paste build123d source.
          </p>
        )}
        <div className="space-y-1">
          {rows.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-3 rounded bg-zinc-800/50 px-3 py-1.5 text-sm"
            >
              <span className="font-mono text-sm text-amber-400">{p.id}</span>
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="text-sm text-zinc-300">
                v{p.version} - {p.volume_cm3} cm3 -{" "}
                {p.watertight ? "watertight" : "open"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  testid,
  mock,
}: {
  label: string;
  value: string;
  testid: string;
  mock: boolean;
}) {
  return (
    <div
      className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4"
      data-testid={testid}
    >
      <div className="flex items-center gap-2 text-sm text-zinc-300">
        {label}
        {mock && (
          <span className="rounded bg-amber-500/20 px-1.5 text-sm text-amber-300">
            MOCK
          </span>
        )}
      </div>
      <div className="mt-1 text-xl font-semibold">{value}</div>
    </div>
  );
}

function Feature({
  label,
  on,
  text,
}: {
  label: string;
  on?: boolean;
  text?: string;
}) {
  return (
    <div className="flex items-center justify-between rounded bg-zinc-900/60 px-3 py-1.5">
      <span className="text-sm text-zinc-300">{label}</span>
      <span
        className={`text-sm font-semibold ${
          text
            ? "font-mono text-amber-400"
            : on
              ? "text-green-400"
              : "text-zinc-400"
        }`}
      >
        {text ?? (on ? "yes" : "no")}
      </span>
    </div>
  );
}

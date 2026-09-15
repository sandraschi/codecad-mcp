import { useCallback, useEffect, useState } from "react";
import { api, type Capabilities } from "../lib/api";
import { useLLMStore } from "../store/llm";

interface ModelList {
  models: string[];
  source: string;
}

export default function Settings() {
  const store = useLLMStore();
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [models, setModels] = useState<ModelList>({ models: [], source: "" });
  const [busy, setBusy] = useState(false);

  const loadModels = useCallback((provider: string) => {
    if (!provider) return;
    setBusy(true);
    api
      .models(provider)
      .then(setModels)
      .catch(() => setModels({ models: [], source: "unavailable" }))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    api
      .capabilities()
      .then(setCaps)
      .catch(() => setCaps(null));
    api
      .providers()
      .then((d) => {
        store.setProviders(d.providers);
        store.setDetected(d.detected);
        store.setGpu(d.gpu_hint?.detected ?? false, d.gpu_hint?.vendor ?? null);
        store.setProbed(true);
      })
      .catch(() => store.setProbed(true));
  }, [store]);

  useEffect(() => {
    loadModels(store.provider);
  }, [store.provider, loadModels]);

  return (
    <div className="space-y-6 p-8" data-testid="settings-page">
      <h1 className="text-xl font-bold">Settings</h1>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-1 text-sm font-semibold text-zinc-200">
          Local LLM Providers
        </h2>
        <p className="mb-3 text-sm text-zinc-300">
          Free and local-first. Chat and <code>cad_agentic_workflow</code> use
          the active provider through the backend proxy - keys never touch the
          browser.
        </p>
        {store.gpuDetected && (
          <p
            data-testid="llm-gpu-hint"
            className="mb-3 rounded border border-green-700/40 bg-green-950/30 p-2 text-sm text-green-200"
          >
            GPU detected ({store.gpuVendor}) but no local engine is running.
            Ollama would use it - <code>winget install Ollama.Ollama</code>.
          </p>
        )}

        <div className="space-y-2">
          {store.providers.map((p) => (
            <div
              key={p.id}
              data-testid={`llm-provider-card-${p.id}`}
              className={`rounded border p-3 ${
                store.provider === p.id
                  ? "border-amber-500/50 bg-zinc-800/60"
                  : "border-zinc-800 bg-zinc-900/40"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    p.detected ? "bg-green-500" : "bg-zinc-600"
                  }`}
                />
                <span className="font-mono text-sm text-zinc-100">{p.id}</span>
                <span className="text-sm text-zinc-300">{p.label}</span>
                <span
                  className={`rounded px-2 py-0.5 text-sm ${
                    p.kind === "local"
                      ? "bg-green-900/40 text-green-200"
                      : "bg-amber-900/40 text-amber-200"
                  }`}
                >
                  {p.kind === "local" ? "Local / free" : "Cloud / paid"}
                </span>
                <span className="text-sm text-zinc-300">
                  {p.detected
                    ? "detected"
                    : p.needs_key && !p.configured
                      ? `set ${p.key_env}`
                      : "not found"}
                </span>
                <button
                  type="button"
                  data-testid={`llm-test-${p.id}`}
                  onClick={() => loadModels(p.id)}
                  className="ml-auto rounded bg-zinc-700 px-2 py-1 text-sm text-zinc-100 hover:bg-zinc-600"
                >
                  Test
                </button>
                <button
                  type="button"
                  onClick={() => store.setProvider(p.id)}
                  className="rounded bg-amber-500 px-2 py-1 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
                >
                  Use
                </button>
              </div>
            </div>
          ))}
          {store.providers.length === 0 && (
            <p className="text-sm text-zinc-300">
              No providers probed yet. The backend probes Ollama (:11434), LM
              Studio (:1234), and vLLM (:8000) on demand.
            </p>
          )}
        </div>
      </section>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-3 text-sm font-semibold text-zinc-200">
          Active provider and model
        </h2>
        <div className="flex flex-wrap gap-2">
          <select
            data-testid="llm-provider-select"
            value={store.provider}
            onChange={(e) => store.setProvider(e.target.value)}
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100"
          >
            {store.providers.length === 0 && (
              <option value={store.provider}>{store.provider}</option>
            )}
            {store.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id}
              </option>
            ))}
          </select>
          <select
            data-testid="llm-model-select"
            value={store.model}
            onChange={(e) => store.setModel(e.target.value)}
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100"
          >
            {models.models.length === 0 && (
              <option value={store.model}>{store.model}</option>
            )}
            {models.models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <span className="self-center text-sm text-zinc-300">
            {busy ? "probing" : `models: ${models.source || "n/a"}`}
          </span>
        </div>
        <p className="mt-3 text-sm text-zinc-300">
          Saved to <code>localStorage</code> keys <code>llm_provider</code> /{" "}
          <code>llm_model</code>.
        </p>
      </section>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-3 text-sm font-semibold text-zinc-200">
          Server capabilities
        </h2>
        {caps ? (
          <div
            className="grid gap-2 sm:grid-cols-2"
            data-testid="capabilities-panel"
          >
            <Row
              label="Server"
              value={`${caps.server.name} v${caps.server.version}`}
            />
            <Row label="FastMCP" value={caps.server.fastmcp} />
            <Row label="Transport" value={caps.runtime.transport} />
            <Row label="Tools" value={String(caps.tool_surface.total)} />
            <Row
              label="Sampling"
              value={caps.features.sampling ? "yes" : "no"}
            />
            <Row
              label="Agentic workflows"
              value={caps.features.agentic_workflows ? "yes" : "no"}
            />
            <Row label="Prompts" value={caps.features.prompts ? "yes" : "no"} />
            <Row label="Skills" value={caps.features.skills ? "yes" : "no"} />
          </div>
        ) : (
          <p className="text-sm text-zinc-300">
            Capabilities unavailable - backend offline.
          </p>
        )}
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded bg-zinc-800/50 px-3 py-1.5">
      <span className="text-sm text-zinc-300">{label}</span>
      <span className="font-mono text-sm text-amber-400">{value}</span>
    </div>
  );
}

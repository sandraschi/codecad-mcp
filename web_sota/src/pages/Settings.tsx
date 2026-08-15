import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useLLMStore } from "../store/llm";

interface Probe {
  detected: boolean;
  base_url?: string;
  provider?: string;
  model?: string;
}

export default function Settings() {
  const store = useLLMStore();
  const [probes, setProbes] = useState<Record<string, Probe>>({});

  useEffect(() => {
    api.providers().then((r) => {
      setProbes(r as unknown as Record<string, Probe>);
      const detected = Object.entries(r)
        .filter(([, v]) => (v as Probe).detected === true)
        .map(([k]) => k);
      store.setDetected(detected);
    }).catch(() => setProbes({}));
  }, []);

  return (
    <div className="space-y-6 p-8" data-testid="settings-page">
      <h1 className="text-xl font-bold">Settings</h1>
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-3 text-sm font-semibold text-zinc-300">Local LLM Provider</h2>
        {Object.entries(probes)
          .filter(([k]) => k !== "selected")
          .map(([name, p]) => (
            <div key={name} className="flex items-center gap-2 py-1 text-sm" data-testid={`provider-${name}`}>
              <span className={`h-2 w-2 rounded-full ${"detected" in p && p.detected ? "bg-green-500" : "bg-zinc-600"}`} />
              <span className="font-mono">{name}</span>
              <span className="text-xs text-zinc-500">{("detected" in p && p.detected ? "detected" : "not found")}</span>
            </div>
          ))}
        <div className="mt-3 flex gap-2">
          <select
            data-testid="llm-provider-select"
            value={store.provider}
            onChange={(e) => store.setProvider(e.target.value)}
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100"
          >
            {store.detected.length ? (
              store.detected.map((d) => <option key={d}>{d}</option>)
            ) : (
              <option>No local LLM detected</option>
            )}
          </select>
          <input
            data-testid="llm-model-select"
            value={store.model}
            onChange={(e) => store.setModel(e.target.value)}
            className="flex-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100"
          />
        </div>
        {!store.detected.length && (
          <p className="mt-3 text-xs text-amber-400">Install Ollama or LM Studio to enable AI features.</p>
        )}
      </section>
    </div>
  );
}

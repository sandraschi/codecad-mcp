import { useState } from "react";
import { api } from "../lib/api";

const DEFAULT_SOURCE = `from build123d import *
result = Box(40, 20, 5)`;

export default function Create() {
  const [name, setName] = useState("part");
  const [source, setSource] = useState(DEFAULT_SOURCE);
  const [density, setDensity] = useState("1.0");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    const r = await api.mcpCall("cad_part", {
      operation: "create",
      source,
      name,
      density: Number(density),
    });
    setResult(r);
    setBusy(false);
  };

  return (
    <div className="p-8" data-testid="create-page">
      <h1 className="mb-4 text-xl font-bold">Create Part</h1>
      <div className="mb-3 flex gap-2">
        <input
          data-testid="input-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-40 rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm"
        />
        <input
          data-testid="input-density"
          value={density}
          onChange={(e) => setDensity(e.target.value)}
          placeholder="density g/cm3"
          className="w-40 rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm"
        />
        <button
          data-testid="run-create"
          disabled={busy}
          onClick={create}
          className="rounded bg-amber-500 px-4 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "Compiling (60s max)…" : "Create"}
        </button>
      </div>
      <textarea
        data-testid="input-source"
        value={source}
        onChange={(e) => setSource(e.target.value)}
        rows={14}
        className="w-full rounded border border-zinc-700 bg-zinc-900 p-3 font-mono text-sm text-zinc-200"
        placeholder="from build123d import *&#10;result = ..."
      />
      {result && (
        <pre className="mt-4 max-h-72 overflow-auto rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}

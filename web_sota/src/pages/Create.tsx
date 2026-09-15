import { useState } from "react";
import { api } from "../lib/api";

const DEFAULT_SOURCE = `from build123d import *
result = Box(40, 20, 5)`;

interface CreateResult {
  success?: boolean;
  part?: { id?: string; volume_cm3?: number; watertight?: boolean };
  error?: string;
  error_type?: string;
  [key: string]: unknown;
}

export default function Create() {
  const [name, setName] = useState("part");
  const [source, setSource] = useState(DEFAULT_SOURCE);
  const [density, setDensity] = useState("1.0");
  const [result, setResult] = useState<CreateResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await api.mcpCall("cad_part", {
        operation: "create",
        source,
        name,
        density: Number(density),
      });
      const body = (r.result ?? r) as CreateResult;
      setResult(body);
      if (body.success === false) {
        setError(body.error ?? "compile failed");
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-8" data-testid="create-page">
      <h1 className="mb-2 text-xl font-bold">Create Part</h1>
      <p className="mb-4 max-w-3xl text-sm text-zinc-200">
        Write build123d Python that binds the finished object to{" "}
        <code className="text-amber-400">result</code>. Dimensions are
        millimetres. Only build123d, math, and numpy may be imported, and the
        source runs in an isolated subprocess with a 60s budget. Not sure where
        to start? See{" "}
        <a href="/library" className="underline">
          Library
        </a>
        .
      </p>

      <div className="mb-3 flex flex-wrap gap-2">
        <input
          data-testid="input-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="part name"
          className="w-40 rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 placeholder-zinc-400"
        />
        <input
          data-testid="input-density"
          value={density}
          onChange={(e) => setDensity(e.target.value)}
          placeholder="density g/cm3"
          className="w-40 rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 placeholder-zinc-400"
        />
        <button
          type="button"
          data-testid="run-create"
          disabled={busy}
          onClick={() => void create()}
          className="rounded bg-amber-500 px-4 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "Compiling (60s max)." : "Create"}
        </button>
      </div>

      <textarea
        data-testid="input-source"
        value={source}
        onChange={(e) => setSource(e.target.value)}
        rows={14}
        spellCheck={false}
        className="w-full rounded border border-zinc-700 bg-zinc-900 p-3 font-mono text-sm text-zinc-200"
        placeholder={"from build123d import *\nresult = ..."}
      />

      {error && (
        <div
          data-testid="create-error"
          className="mt-3 flex items-start justify-between gap-3 rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
        >
          <div>
            <div className="font-semibold">Compile failed</div>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-sm">
              {error}
            </pre>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 rounded bg-red-900/60 px-2 py-0.5 hover:bg-red-800"
          >
            Dismiss
          </button>
        </div>
      )}

      {result?.success && result.part && (
        <div
          data-testid="create-success"
          className="mt-3 rounded border border-green-700/50 bg-green-950/30 p-3 text-sm text-green-200"
        >
          Created <span className="font-mono">{result.part.id}</span> -{" "}
          {result.part.volume_cm3} cm3 -{" "}
          {result.part.watertight ? "watertight" : "NOT watertight"}
        </div>
      )}

      {result && (
        <pre className="mt-3 max-h-72 overflow-auto rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}

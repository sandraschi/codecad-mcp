import { useState } from "react";

interface Result {
  success: boolean;
  error?: string;
  [key: string]: unknown;
}

export async function runTool(name: string, args: Record<string, unknown>): Promise<Result> {
  const r = await fetch("/api/mcp-call", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool: name, arguments: args }),
  });
  if (!r.ok) return { success: false, error: `HTTP ${r.status}` };
  const body = await r.json();
  return (body.result ?? body) as Result;
}

export function ToolRunner({
  tool,
  fields,
  examples,
  argsBuilder,
}: {
  tool: string;
  fields: { key: string; label: string; placeholder: string }[];
  examples: string[][];
  argsBuilder: (values: Record<string, string>) => Record<string, unknown>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (override?: Record<string, string>) => {
    setBusy(true);
    const merged = { ...values, ...(override ?? {}) };
    try {
      setResult(await runTool(tool, argsBuilder(merged)));
    } catch (e) {
      setResult({ success: false, error: String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-mono text-sm text-amber-400">{tool}</h3>
        <div className="flex gap-2">
          {examples.map((ex, i) => (
            <button
              key={i}
              onClick={() => run(Object.fromEntries(ex.map((k, j) => [fields[j]?.key ?? `p${j}`, k])))}
              className="rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
            >
              {fields[0]?.label ?? "Example"} {i + 1}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {fields.map((f) => (
          <input
            key={f.key}
            placeholder={f.placeholder}
            data-testid={`input-${f.key}`}
            value={values[f.key] ?? ""}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 placeholder-zinc-500"
          />
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          data-testid="run-tool"
          disabled={busy}
          onClick={() => run()}
          className="rounded bg-amber-500 px-3 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "Running…" : "Run"}
        </button>
      </div>
      {result && (
        <pre className="mt-3 max-h-72 overflow-auto rounded bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}

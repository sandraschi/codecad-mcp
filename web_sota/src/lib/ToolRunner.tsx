import { useState } from "react";

interface Result {
  success: boolean;
  error?: string;
  [key: string]: unknown;
}

export async function runTool(
  name: string,
  args: Record<string, unknown>,
): Promise<Result> {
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
  const [error, setError] = useState<string | null>(null);

  const run = async (override?: Record<string, string>) => {
    setBusy(true);
    setError(null);
    const merged = { ...values, ...(override ?? {}) };
    try {
      const r = await runTool(tool, argsBuilder(merged));
      setResult(r);
      if (r.success === false) setError(r.error ?? "tool returned failure");
    } catch (e) {
      setError(String(e));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono text-sm text-amber-400">{tool}</h3>
        <div className="flex flex-wrap gap-2">
          {examples.map((ex, i) => (
            <button
              key={ex.join("|")}
              type="button"
              data-testid={`example-${i + 1}`}
              onClick={() =>
                void run(
                  Object.fromEntries(
                    ex.map((k, j) => [fields[j]?.key ?? `p${j}`, k]),
                  ),
                )
              }
              className="rounded bg-zinc-800 px-2 py-1 text-sm text-zinc-200 hover:bg-zinc-700"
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
            onChange={(e) =>
              setValues((v) => ({ ...v, [f.key]: e.target.value }))
            }
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 placeholder-zinc-400"
          />
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          data-testid="run-tool"
          disabled={busy}
          onClick={() => void run()}
          className="rounded bg-amber-500 px-3 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "Running." : "Run"}
        </button>
      </div>

      {error && (
        <div
          data-testid="tool-error"
          className="mt-3 rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {result && (
        <pre className="mt-3 max-h-72 overflow-auto rounded bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}

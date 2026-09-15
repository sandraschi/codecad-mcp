import { useEffect, useState } from "react";
import { api, type ToolInfo } from "../lib/api";

export default function Tools() {
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [selected, setSelected] = useState<ToolInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    api
      .tools()
      .then((r) => {
        setTools(r.tools);
        if (r.tools.length) setSelected(r.tools[0]);
      })
      .catch((err) => {
        setError(String(err));
        setTools([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const visible = tools.filter(
    (t) =>
      !filter ||
      t.name.toLowerCase().includes(filter.toLowerCase()) ||
      (t.description ?? "").toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div className="flex gap-4 p-8" data-testid="tools-page">
      <div className="w-72 shrink-0 space-y-2">
        <h1 className="text-xl font-bold">Tools</h1>
        <p className="text-sm text-zinc-300">
          {loading
            ? "Loading."
            : `${tools.length} MCP tools, discovered live from the server.`}
        </p>
        <input
          data-testid="tools-search"
          data-search-input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="filter tools"
          className="w-full rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 placeholder-zinc-400"
        />
        <div className="space-y-1">
          {visible.map((t) => (
            <button
              key={t.name}
              type="button"
              data-testid={`tool-${t.name}`}
              onClick={() => setSelected(t)}
              className={`block w-full rounded px-2 py-1.5 text-left font-mono text-sm ${
                selected?.name === t.name
                  ? "bg-zinc-800 text-amber-400"
                  : "text-zinc-200 hover:bg-zinc-800/60"
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        {error && (
          <div
            data-testid="tools-error"
            className="mb-3 rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
          >
            {error}
          </div>
        )}
        {selected ? (
          <>
            <h2 className="font-mono text-lg text-amber-400">
              {selected.name}
            </h2>
            <p className="mt-2 text-sm text-zinc-200">{selected.description}</p>
            <h3 className="mt-4 text-sm font-semibold text-zinc-200">
              Input schema
            </h3>
            <pre className="mt-1 max-h-[60vh] overflow-auto rounded bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
              {JSON.stringify(selected.input_schema, null, 2)}
            </pre>
          </>
        ) : (
          <p className="text-sm text-zinc-300" data-testid="tools-empty">
            Select a tool to inspect its schema.
          </p>
        )}
      </div>
    </div>
  );
}

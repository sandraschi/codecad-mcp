import { useEffect, useState } from "react";
import { api, type ToolInfo } from "../lib/api";

export default function Tools() {
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [selected, setSelected] = useState<ToolInfo | null>(null);

  useEffect(() => {
    api.tools().then((r) => setTools(r.tools)).catch(() => setTools([]));
  }, []);

  return (
    <div className="flex gap-4 p-8" data-testid="tools-page">
      <div className="w-64 shrink-0 space-y-1">
        <h1 className="mb-2 text-xl font-bold">Tools</h1>
        {tools.map((t) => (
          <button
            key={t.name}
            data-testid={`tool-${t.name}`}
            onClick={() => setSelected(t)}
            className={`block w-full rounded px-2 py-1.5 text-left font-mono text-xs ${
              selected?.name === t.name ? "bg-zinc-800 text-amber-400" : "text-zinc-400 hover:bg-zinc-800/60"
            }`}
          >
            {t.name}
          </button>
        ))}
      </div>
      <div className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        {selected ? (
          <>
            <h2 className="font-mono text-lg text-amber-400">{selected.name}</h2>
            <p className="mt-2 text-sm text-zinc-300">{selected.description}</p>
            <pre className="mt-4 max-h-[60vh] overflow-auto rounded bg-zinc-950 p-3 text-xs text-zinc-400">
              {JSON.stringify(selected.input_schema, null, 2)}
            </pre>
          </>
        ) : (
          <p className="text-sm text-zinc-500">Select a tool to inspect its schema.</p>
        )}
      </div>
    </div>
  );
}

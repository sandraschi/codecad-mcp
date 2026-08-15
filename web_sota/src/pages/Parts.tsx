import { useEffect, useState } from "react";
import { api, type PartRecord } from "../lib/api";

export default function Parts() {
  const [parts, setParts] = useState<PartRecord[]>([]);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);

  const refresh = () => api.dashboard().then((d) => setParts(d.parts)).catch(() => setParts([]));

  useEffect(() => {
    refresh();
  }, []);

  const inspect = async (id: string) => {
    const r = await api.mcpCall("cad_part", { operation: "get_source", part_id: id });
    setDetail({ id, source: String(r.result ?? "") });
  };

  const remove = async (id: string) => {
    await api.mcpCall("cad_part", { operation: "delete", part_id: id });
    setDetail(null);
    refresh();
  };

  return (
    <div className="flex gap-4 p-8" data-testid="parts-page">
      <div className="flex-1">
        <h1 className="mb-4 text-xl font-bold">Part Depot</h1>
        {parts.length === 0 && <p className="text-sm text-zinc-500">Empty depot.</p>}
        <div className="space-y-1">
          {parts.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded bg-zinc-800/50 px-3 py-2 text-sm">
              <span className="font-mono text-xs text-amber-400">{p.id}</span>
              <span>{p.name}</span>
              <span className="text-xs text-zinc-400">
                v{p.version} · {p.volume_cm3} cm3 · {p.watertight ? "watertight" : "open"} · {p.mass_g} g
              </span>
              <span className="flex gap-2">
                <button data-testid={`inspect-${p.id}`} onClick={() => inspect(p.id)} className="rounded bg-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-600">
                  Source
                </button>
                <button onClick={() => remove(p.id)} className="rounded bg-red-900/60 px-2 py-0.5 text-xs hover:bg-red-800">
                  Delete
                </button>
              </span>
            </div>
          ))}
        </div>
      </div>
      {detail && (
        <div className="w-1/2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
          <h2 className="mb-2 font-mono text-sm text-amber-400">{String(detail.id)} - source</h2>
          <pre className="max-h-[70vh] overflow-auto rounded bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
            {String(detail.source ?? "")}
          </pre>
        </div>
      )}
    </div>
  );
}



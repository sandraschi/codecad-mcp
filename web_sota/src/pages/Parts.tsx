import { useCallback, useEffect, useState } from "react";
import { api, type PartRecord } from "../lib/api";

export default function Parts() {
  const [parts, setParts] = useState<PartRecord[]>([]);
  const [detail, setDetail] = useState<{ id: string; source: string } | null>(
    null,
  );
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api.dashboard();
      setParts(d.parts);
    } catch (err) {
      setError(String(err));
      setParts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const inspect = async (id: string) => {
    try {
      const r = await api.mcpCall("cad_part", {
        operation: "get_source",
        part_id: id,
      });
      const body = (r.result ?? {}) as { source?: string };
      setDetail({ id, source: String(body.source ?? "no source returned") });
    } catch (err) {
      setError(String(err));
    }
  };

  const remove = async (id: string) => {
    try {
      await api.mcpCall("cad_part", { operation: "delete", part_id: id });
      setDetail(null);
      await refresh();
    } catch (err) {
      setError(String(err));
    }
  };

  const visible = parts.filter(
    (p) =>
      !filter ||
      p.id.toLowerCase().includes(filter.toLowerCase()) ||
      (p.name ?? "").toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div className="flex gap-4 p-8" data-testid="parts-page">
      <div className="flex-1">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold">Part Depot</h1>
          <input
            data-testid="parts-search"
            data-search-input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="filter by id or name"
            className="rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 placeholder-zinc-400"
          />
          <button
            type="button"
            data-testid="parts-refresh"
            onClick={() => void refresh()}
            className="rounded bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
          >
            Refresh
          </button>
          <span className="text-sm text-zinc-300" data-testid="parts-count">
            {visible.length} of {parts.length}
          </span>
        </div>

        {error && (
          <div
            data-testid="parts-error"
            className="mb-3 flex items-center justify-between rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded bg-red-900/60 px-2 py-0.5 hover:bg-red-800"
            >
              Retry
            </button>
          </div>
        )}

        <div className="mb-4 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
          <h2 className="text-sm font-semibold text-amber-400">
            What is the depot?
          </h2>
          <p className="mt-1 text-sm text-zinc-200">
            Every part you create is stored here as a versioned folder: its
            Python source plus the exported STEP file, indexed in a small SQLite
            DB under <code className="text-amber-400">parts/</code>. Editing a
            part adds a new version (v2, v3, ...) and keeps the old ones.
          </p>
          <p className="mt-1 text-sm text-zinc-300">
            It starts empty on a fresh install. A populated list after running
            tests is expected - tests create real parts. The depot is
            gitignored, so deleting <code>parts/</code> only loses your own
            work.
          </p>
        </div>

        {loading && <p className="text-sm text-zinc-300">Loading depot.</p>}

        {!loading && visible.length === 0 && (
          <p className="text-sm text-zinc-300" data-testid="parts-empty">
            No parts yet. Open Create, paste build123d source, and press Create.
          </p>
        )}

        <div className="space-y-1">
          {visible.map((p) => (
            <div
              key={p.id}
              data-testid={`part-${p.id}`}
              className="flex items-center justify-between gap-3 rounded bg-zinc-800/50 px-3 py-2 text-sm"
            >
              <span className="font-mono text-sm text-amber-400">{p.id}</span>
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="text-sm text-zinc-300">
                v{p.version} - {p.volume_cm3} cm3 -{" "}
                {p.watertight ? "watertight" : "open"} - {p.mass_g} g
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  data-testid={`inspect-${p.id}`}
                  onClick={() => void inspect(p.id)}
                  className="rounded bg-zinc-700 px-2 py-0.5 text-sm hover:bg-zinc-600"
                >
                  Source
                </button>
                <button
                  type="button"
                  data-testid={`delete-${p.id}`}
                  onClick={() => void remove(p.id)}
                  className="rounded bg-red-900/60 px-2 py-0.5 text-sm hover:bg-red-800"
                >
                  Delete
                </button>
              </span>
            </div>
          ))}
        </div>
      </div>

      {detail && (
        <div className="w-1/2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
          <h2 className="mb-2 font-mono text-sm text-amber-400">
            {detail.id} - source
          </h2>
          <pre className="max-h-[70vh] overflow-auto rounded bg-zinc-950 p-3 font-mono text-sm text-zinc-300">
            {detail.source}
          </pre>
        </div>
      )}
    </div>
  );
}

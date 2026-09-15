import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";

const LEVELS = ["", "INFO", "WARNING", "ERROR"];

export default function Logs() {
  const [logs, setLogs] = useState<string[]>([]);
  const [level, setLevel] = useState("");
  const [search, setSearch] = useState("");
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [auto, setAuto] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await api.logs(300, level, search);
      setLogs(r.logs);
      setTotal(r.total_matching);
    } catch (err) {
      setError(String(err));
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [level, search]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!auto) return;
    const t = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(t);
  }, [auto, load]);

  const exportLogs = () => {
    const blob = new Blob([logs.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `codecad-logs-${new Date().toISOString().slice(0, 19).replace(/[:.]/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-8" data-testid="logs-page">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Logs</h1>
        <select
          data-testid="logs-level"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100"
        >
          {LEVELS.map((l) => (
            <option key={l || "all"} value={l}>
              {l || "all levels"}
            </option>
          ))}
        </select>
        <input
          data-testid="logs-search"
          data-search-input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="filter text"
          className="rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 placeholder-zinc-400"
        />
        <label className="flex items-center gap-2 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
          />
          auto-refresh
        </label>
        <button
          type="button"
          data-testid="logs-refresh"
          onClick={() => void load()}
          className="rounded bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
        >
          Refresh
        </button>
        <button
          type="button"
          data-testid="logs-export"
          onClick={exportLogs}
          disabled={logs.length === 0}
          className="rounded bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
        >
          Export
        </button>
        <span className="text-sm text-zinc-300" data-testid="logs-count">
          {loading ? "loading" : `${logs.length} shown / ${total} matching`}
        </span>
      </div>

      {error && (
        <div
          data-testid="logs-error"
          className="mb-3 flex items-center justify-between rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded bg-red-900/60 px-2 py-0.5 hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && logs.length === 0 && (
        <p className="mb-3 text-sm text-zinc-300" data-testid="logs-empty">
          No log lines match this filter.
        </p>
      )}

      <pre className="h-[70vh] overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-sm text-zinc-300">
        {logs.map((l) => (
          <div key={l}>{l}</div>
        ))}
      </pre>
    </div>
  );
}

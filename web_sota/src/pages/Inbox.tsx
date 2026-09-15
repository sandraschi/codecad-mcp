import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type PartRecord } from "../lib/api";

const REVIEWED_KEY = "codecad-inbox-reviewed";

function loadReviewed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(REVIEWED_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

interface Item {
  id: string;
  kind: "part" | "log";
  title: string;
  detail: string;
}

/**
 * Depot activity feed: new/updated parts plus backend log lines. There is no
 * synthetic data - an empty depot shows an honest empty state.
 */
export default function Inbox() {
  const [parts, setParts] = useState<PartRecord[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [reviewed, setReviewed] = useState<string[]>(loadReviewed);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, logRes] = await Promise.all([api.dashboard(), api.logs(50)]);
      setParts(dash.parts);
      setLogs(logRes.logs);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const items: Item[] = useMemo(() => {
    const partItems: Item[] = parts.map((p) => ({
      id: `part-${p.id}-v${p.version}`,
      kind: "part",
      title: `${p.name || "part"} v${p.version}`,
      detail: `${p.id} - ${p.volume_cm3} cm3 - ${
        p.watertight ? "watertight" : "open"
      } - ${p.mass_g} g`,
    }));
    const logItems: Item[] = logs.slice(-20).map((l, i) => ({
      id: `log-${i}-${l.slice(0, 24)}`,
      kind: "log",
      title: "server log",
      detail: l,
    }));
    return [...partItems, ...logItems];
  }, [parts, logs]);

  const toggle = (id: string) => {
    const next = reviewed.includes(id)
      ? reviewed.filter((r) => r !== id)
      : [...reviewed, id];
    setReviewed(next);
    try {
      localStorage.setItem(REVIEWED_KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  };

  const unreviewed = items.filter((i) => !reviewed.includes(i.id));

  return (
    <div className="p-8" data-testid="inbox-page">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Inbox</h1>
        <span className="text-sm text-zinc-300" data-testid="inbox-count">
          {unreviewed.length} unreviewed of {items.length}
        </span>
        <button
          type="button"
          data-testid="inbox-refresh"
          onClick={() => void load()}
          className="rounded bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
        >
          Refresh
        </button>
      </div>

      {loading && <p className="text-sm text-zinc-300">Loading activity.</p>}

      {error && (
        <div
          data-testid="inbox-error"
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

      {!loading && !error && items.length === 0 && (
        <p className="text-sm text-zinc-300" data-testid="inbox-empty">
          Nothing yet. Create a part and it will show up here.
        </p>
      )}

      <div className="space-y-1">
        {items.map((item) => (
          <div
            key={item.id}
            data-testid={`inbox-item-${item.kind}`}
            className={`flex items-start justify-between gap-3 rounded border px-3 py-2 ${
              reviewed.includes(item.id)
                ? "border-zinc-800/60 bg-zinc-900/30 opacity-60"
                : "border-zinc-800 bg-zinc-900/60"
            }`}
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold text-zinc-100">
                {item.title}
              </div>
              <div className="truncate font-mono text-sm text-zinc-300">
                {item.detail}
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggle(item.id)}
              className="shrink-0 rounded bg-zinc-800 px-2 py-1 text-sm text-zinc-200 hover:bg-zinc-700"
            >
              {reviewed.includes(item.id) ? "Unreview" : "Mark reviewed"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

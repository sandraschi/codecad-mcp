import { useCallback, useEffect, useState } from "react";

interface FleetApp {
  port: number;
  name: string;
  description: string;
}

interface FleetApps {
  success: boolean;
  known: FleetApp[];
  experimental: FleetApp[];
  count?: number;
  registry?: string;
  note?: string;
}

/** Fleet app discovery from the mcp-central-docs port registry (no hardcoded list). */
export default function AppsHub() {
  const [data, setData] = useState<FleetApps | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/fleet/apps");
      if (!r.ok) throw new Error(`/api/fleet/apps: HTTP ${r.status}`);
      setData((await r.json()) as FleetApps);
    } catch (err) {
      setError(String(err));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="p-8" data-testid="apps-page">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Apps Hub</h1>
        <button
          type="button"
          data-testid="apps-refresh"
          onClick={() => void load()}
          className="rounded bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
        >
          Refresh
        </button>
        {data?.registry && (
          <span className="text-sm text-zinc-300">
            registry: {data.registry}
          </span>
        )}
      </div>

      {loading && (
        <p className="text-sm text-zinc-300">Discovering fleet apps.</p>
      )}

      {error && (
        <div
          data-testid="apps-error"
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

      {data?.note && (
        <p className="mb-3 text-sm text-zinc-300" data-testid="apps-note">
          {data.note}
        </p>
      )}

      {data && data.known.length === 0 && !data.note && (
        <p className="text-sm text-zinc-300">Registry contained no entries.</p>
      )}

      {data && data.known.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold text-zinc-200">
            Registered ({data.known.length})
          </h2>
          <div className="space-y-1" data-testid="apps-known">
            {data.known.map((app) => (
              <div
                key={`${app.port}-${app.name}`}
                className={`flex items-center gap-3 rounded border px-3 py-2 ${
                  app.name === "codecad-mcp"
                    ? "border-amber-500/50 bg-amber-950/20"
                    : "border-zinc-800 bg-zinc-900/60"
                }`}
              >
                <span className="w-16 font-mono text-sm text-amber-400">
                  {app.port}
                </span>
                <span className="w-48 truncate font-mono text-sm text-zinc-100">
                  {app.name}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-zinc-300">
                  {app.description}
                </span>
                <a
                  href={`http://127.0.0.1:${app.port}/`}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded bg-zinc-800 px-2 py-1 text-sm text-zinc-200 hover:bg-zinc-700"
                >
                  Open
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-zinc-200">
          Experimental (not in registry)
        </h2>
        {data && data.experimental.length > 0 ? (
          <div className="space-y-1" data-testid="apps-experimental">
            {data.experimental.map((app) => (
              <div
                key={`${app.port}-${app.name}`}
                className="flex items-center gap-3 rounded border border-zinc-800/60 bg-zinc-900/30 px-3 py-2"
              >
                <span className="w-16 font-mono text-sm text-zinc-300">
                  {app.port}
                </span>
                <span className="font-mono text-sm text-zinc-200">
                  {app.name}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p
            className="text-sm text-zinc-300"
            data-testid="apps-experimental-empty"
          >
            None detected.
          </p>
        )}
      </section>
    </div>
  );
}

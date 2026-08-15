import { useEffect, useState } from "react";
import { api } from "../lib/api";

export default function Logs() {
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    const load = () => api.logs(300).then((r) => setLogs(r.logs)).catch(() => setLogs([]));
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="p-8" data-testid="logs-page">
      <h1 className="mb-4 text-xl font-bold">Logs</h1>
      <pre className="h-[70vh] overflow-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-400">
        {logs.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </pre>
    </div>
  );
}

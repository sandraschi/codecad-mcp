import { useEffect, useState } from "react";
import { api, type PartRecord } from "../lib/api";

export default function Export() {
  const [parts, setParts] = useState<PartRecord[]>([]);
  const [partId, setPartId] = useState("");
  const [format, setFormat] = useState("step");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    api.dashboard().then((d) => {
      setParts(d.parts);
      if (d.parts.length) setPartId(d.parts[0].id);
    }).catch(() => setParts([]));
  }, []);

  const doExport = async () => {
    const r = await api.mcpCall("cad_export", { operation: format, part_id: partId });
    setResult(r);
  };

  return (
    <div className="p-8" data-testid="export-page">
      <h1 className="mb-4 text-xl font-bold">Export</h1>
      <div className="mb-3 flex gap-2">
        <select
          data-testid="part-select"
          value={partId}
          onChange={(e) => setPartId(e.target.value)}
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm"
        >
          {parts.map((p) => (
            <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
          ))}
        </select>
        <select
          data-testid="format-select"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm"
        >
          <option value="step">STEP</option>
          <option value="stl">STL</option>
          <option value="3mf">3MF</option>
          <option value="dxf">DXF</option>
          <option value="gltf">GLTF</option>
          <option value="technical_drawing">Technical drawing (SVG)</option>
        </select>
        <button
          data-testid="run-export"
          onClick={doExport}
          className="rounded bg-amber-500 px-4 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
        >
          Export
        </button>
      </div>
      {result && (
        <pre className="mt-4 max-h-72 overflow-auto rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { api, type PartRecord } from "../lib/api";

const FORMATS = [
  { id: "step", label: "STEP - manufacturing BREP (the main output)" },
  { id: "stl", label: "STL - mesh for slicers / 3D printing" },
  { id: "3mf", label: "3MF - additive manufacturing package" },
  { id: "dxf", label: "DXF - 2D cross-section outline (KiCad)" },
  { id: "gltf", label: "GLTF - handoff to blender-mcp / godot-mcp" },
  {
    id: "technical_drawing",
    label: "Technical drawing - orthographic SVG views",
  },
];

interface ExportResult {
  success?: boolean;
  path?: string;
  paths?: Record<string, string>;
  error?: string;
  error_type?: string;
  message?: string;
  [key: string]: unknown;
}

export default function Export() {
  const [parts, setParts] = useState<PartRecord[]>([]);
  const [partId, setPartId] = useState("");
  const [format, setFormat] = useState("step");
  const [result, setResult] = useState<ExportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api.dashboard();
      setParts(d.parts);
      setPartId((prev) => prev || d.parts[0]?.id || "");
    } catch (err) {
      setError(String(err));
      setParts([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const doExport = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await api.mcpCall("cad_export", {
        operation: format,
        part_id: partId,
      });
      const body = (r.result ?? r) as ExportResult;
      setResult(body);
      if (body.success === false) setError(body.error ?? "export failed");
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-8" data-testid="export-page">
      <h1 className="mb-2 text-xl font-bold">Export</h1>
      <p className="mb-4 max-w-3xl text-sm text-zinc-200">
        Turn a depot part into a file other software can use. STEP is the
        manufacturing-grade output; the rest are for 3D printing and downstream
        tools.
      </p>

      {parts.length === 0 && (
        <p className="mb-3 text-sm text-zinc-300" data-testid="export-no-parts">
          No parts in the depot yet - create one first.
        </p>
      )}

      <div className="mb-3 flex flex-wrap gap-2">
        <select
          data-testid="part-select"
          value={partId}
          onChange={(e) => setPartId(e.target.value)}
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100"
        >
          {parts.length === 0 && <option value="">no parts</option>}
          {parts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.id})
            </option>
          ))}
        </select>
        <select
          data-testid="format-select"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100"
        >
          {FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          data-testid="run-export"
          disabled={busy || !partId}
          onClick={() => void doExport()}
          className="rounded bg-amber-500 px-4 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "Exporting." : "Export"}
        </button>
      </div>

      {error && (
        <div
          data-testid="export-error"
          className="mb-3 rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
        >
          <div className="font-semibold">Export failed</div>
          <pre className="mt-1 whitespace-pre-wrap font-mono text-sm">
            {error}
          </pre>
        </div>
      )}

      {result?.success && (
        <div
          data-testid="export-success"
          className="mb-3 rounded border border-green-700/50 bg-green-950/30 p-3 text-sm text-green-200"
        >
          {result.message ?? "Exported."}
          {result.path && (
            <div className="mt-1 font-mono text-sm">{result.path}</div>
          )}
          {result.paths && (
            <ul className="mt-1 font-mono text-sm">
              {Object.entries(result.paths).map(([view, p]) => (
                <li key={view}>
                  {view}: {p}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {result && (
        <pre className="max-h-72 overflow-auto rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}

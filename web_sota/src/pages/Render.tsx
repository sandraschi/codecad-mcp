import { useCallback, useEffect, useState } from "react";
import { api, type PartRecord } from "../lib/api";

interface RenderResult {
  success?: boolean;
  thumbnail_b64?: string;
  render_path_note?: string;
  render_path?: string;
  error?: string;
  [key: string]: unknown;
}

export default function Render() {
  const [parts, setParts] = useState<PartRecord[]>([]);
  const [partId, setPartId] = useState("");
  const [thumb, setThumb] = useState<string | null>(null);
  const [note, setNote] = useState("");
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

  const preview = async (op: string) => {
    if (!partId) return;
    setBusy(true);
    setError(null);
    setThumb(null);
    setNote("");
    try {
      const r = await api.mcpCall("cad_render", {
        operation: op,
        part_id: partId,
      });
      const result = (r.result ?? r) as RenderResult;
      if (result.success === false) {
        setError(result.error ?? "render failed");
        return;
      }
      if (typeof result.thumbnail_b64 === "string") {
        setThumb(`data:image/png;base64,${result.thumbnail_b64}`);
      } else {
        setError("render returned no thumbnail");
      }
      setNote(String(result.render_path_note ?? ""));
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-8" data-testid="render-page">
      <h1 className="mb-2 text-xl font-bold">Render Preview</h1>
      <p className="mb-4 max-w-3xl text-sm text-zinc-200">
        Offscreen preview of a depot part. This projects the mesh to a PNG - a
        flat silhouette, not a shaded render. No GPU is required.
      </p>

      {parts.length === 0 && (
        <p className="mb-3 text-sm text-zinc-300" data-testid="render-no-parts">
          No parts in the depot yet - create one first.
        </p>
      )}

      <div className="mb-3 flex flex-wrap gap-2">
        <select
          data-testid="render-part-select"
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
        <button
          type="button"
          data-testid="run-preview"
          disabled={busy || !partId}
          onClick={() => void preview("preview_png")}
          className="rounded bg-amber-500 px-4 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "Rendering." : "Preview"}
        </button>
        <button
          type="button"
          data-testid="run-multi-angle"
          disabled={busy || !partId}
          onClick={() => void preview("multi_angle")}
          className="rounded bg-zinc-800 px-4 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
        >
          Multi-angle
        </button>
      </div>

      {error && (
        <div
          data-testid="render-error"
          className="mb-3 rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {note && (
        <p className="mb-2 text-sm text-zinc-300" data-testid="render-note">
          {note}
        </p>
      )}

      {thumb && (
        <img
          data-testid="preview-img"
          src={thumb}
          alt="part preview"
          className="max-w-md rounded-lg border border-zinc-800"
        />
      )}
    </div>
  );
}

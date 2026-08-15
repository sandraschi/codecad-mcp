import { useEffect, useState } from "react";
import { api, type PartRecord } from "../lib/api";

export default function Render() {
  const [parts, setParts] = useState<PartRecord[]>([]);
  const [partId, setPartId] = useState("");
  const [thumb, setThumb] = useState<string | null>(null);
  const [note, setNote] = useState<string>("");

  useEffect(() => {
    api.dashboard().then((d) => {
      setParts(d.parts);
      if (d.parts.length) setPartId(d.parts[0].id);
    }).catch(() => setParts([]));
  }, []);

  const preview = async (op = "preview_png") => {
    const r = await api.mcpCall("cad_render", { operation: op, part_id: partId });
    const result = r.result as Record<string, unknown> | undefined;
    if (result && typeof result.thumbnail_b64 === "string") {
      setThumb(`data:image/png;base64,${result.thumbnail_b64}`);
    } else {
      setThumb(null);
    }
    setNote(String(result?.render_path_note ?? ""));
  };

  return (
    <div className="p-8" data-testid="render-page">
      <h1 className="mb-4 text-xl font-bold">Render Preview</h1>
      <div className="mb-3 flex gap-2">
        <select
          value={partId}
          onChange={(e) => setPartId(e.target.value)}
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm"
        >
          {parts.map((p) => (
            <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
          ))}
        </select>
        <button
          data-testid="run-preview"
          onClick={() => preview("preview_png")}
          className="rounded bg-amber-500 px-4 py-1.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
        >
          Preview
        </button>
        <button
          onClick={() => preview("multi_angle")}
          className="rounded bg-zinc-800 px-4 py-1.5 text-sm text-zinc-300 hover:bg-zinc-700"
        >
          Multi-angle
        </button>
      </div>
      {note && <p className="mb-2 text-xs text-zinc-500">{note}</p>}
      {thumb && <img data-testid="preview-img" src={thumb} alt="part preview" className="max-w-md rounded-lg border border-zinc-800" />}
    </div>
  );
}

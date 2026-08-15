import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { api } from "../lib/api";

interface Gen {
  key: string;
  description: string;
  defaults: Record<string, number>;
}

export default function Library() {
  const [cheatsheet, setCheatsheet] = useState<string>("");
  const [gens, setGens] = useState<Gen[]>([]);
  const [generated, setGenerated] = useState<string>("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.mcpCall("cad_library", { operation: "primitives_help" }).then((r) => {
      const res = r.result as Record<string, unknown> | undefined;
      if (res && typeof res.cheatsheet === "string") setCheatsheet(res.cheatsheet);
    }).catch(() => setCheatsheet(""));
    api.mcpCall("cad_library", { operation: "standard_parts" }).then((r) => {
      const res = r.result as Record<string, unknown> | undefined;
      if (res && Array.isArray(res.parts)) setGens(res.parts as Gen[]);
    }).catch(() => setGens([]));
  }, []);

  const generate = async (key: string) => {
    setBusy(true);
    const r = await api.mcpCall("cad_library", { operation: "standard_parts", part_type: key });
    const res = r.result as Record<string, unknown> | undefined;
    if (res && typeof res.source === "string") setGenerated(res.source);
    setBusy(false);
  };

  return (
    <div className="flex gap-4 p-8" data-testid="library-page">
      <div className="w-1/2 space-y-4">
        <h1 className="text-xl font-bold">Library</h1>
        <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
          <h2 className="mb-2 text-sm font-semibold text-zinc-300">Parametric generators</h2>
          {gens.map((g) => (
            <button
              key={g.key}
              data-testid={`gen-${g.key}`}
              disabled={busy}
              onClick={() => generate(g.key)}
              className="mb-1 block w-full rounded bg-zinc-800 px-3 py-2 text-left text-xs hover:bg-zinc-700"
            >
              <span className="font-mono text-amber-400">{g.key}</span>
              <span className="ml-2 text-zinc-400">{g.description}</span>
            </button>
          ))}
        </section>
        {generated && (
          <pre className="max-h-64 overflow-auto rounded bg-zinc-950 p-3 font-mono text-xs text-zinc-300">{generated}</pre>
        )}
      </div>
      <div className="w-1/2">
        <h2 className="mb-2 text-sm font-semibold text-zinc-300">Cheatsheet (primitives_help)</h2>
        <article className="prose-invert max-h-[80vh] overflow-auto rounded-lg border border-zinc-800 bg-zinc-900/60 p-4 text-xs text-zinc-300">
          <ReactMarkdown>{cheatsheet}</ReactMarkdown>
        </article>
      </div>
    </div>
  );
}

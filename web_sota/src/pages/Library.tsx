import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Build123dCard } from "../components/Build123dCard";
import { api } from "../lib/api";

interface Template {
  key: string;
  description: string;
  defaults: Record<string, number>;
  teaches?: string;
}

type Pane = "templates" | "cheatsheet" | "about";

const PANES: { id: Pane; label: string }[] = [
  { id: "templates", label: "Templates" },
  { id: "cheatsheet", label: "Cheatsheet" },
  { id: "about", label: "About build123d" },
];

export default function Library() {
  const [cheatsheet, setCheatsheet] = useState<string>("");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [generated, setGenerated] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pane, setPane] = useState<Pane>("templates");

  useEffect(() => {
    api
      .mcpCall("cad_library", { operation: "primitives_help" })
      .then((r) => {
        const res = r.result as Record<string, unknown> | undefined;
        if (res && typeof res.cheatsheet === "string")
          setCheatsheet(res.cheatsheet);
      })
      .catch((err) => {
        setError(String(err));
        setCheatsheet("");
      });
    api
      .mcpCall("cad_library", { operation: "templates" })
      .then((r) => {
        const res = r.result as Record<string, unknown> | undefined;
        if (res && Array.isArray(res.parts))
          setTemplates(res.parts as Template[]);
      })
      .catch((err) => {
        setError(String(err));
        setTemplates([]);
      });
  }, []);

  const loadTemplate = useCallback(async (key: string) => {
    setBusy(true);
    try {
      const r = await api.mcpCall("cad_library", {
        operation: "templates",
        part_type: key,
      });
      const res = r.result as Record<string, unknown> | undefined;
      if (res && typeof res.source === "string") setGenerated(res.source);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <div className="p-8" data-testid="library-page">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Library</h1>
        <span className="text-sm text-zinc-300">
          Start here before writing part source.
        </span>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" data-testid="library-tabs">
        {PANES.map((p) => (
          <button
            key={p.id}
            type="button"
            data-testid={`library-tab-${p.id}`}
            onClick={() => setPane(p.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              pane === p.id
                ? "bg-amber-500 text-zinc-950"
                : "border border-zinc-700 text-zinc-200 hover:bg-zinc-800"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          data-testid="library-error"
          className="mb-3 rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {pane === "templates" && (
        <div className="space-y-4" data-testid="library-pane-templates">
          <div className="max-w-3xl rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
            <h2 className="text-sm font-semibold text-amber-400">
              Starting points, not a parts catalogue
            </h2>
            <p className="mt-1 text-sm text-zinc-200">
              These {templates.length} templates are runnable build123d source
              you edit and re-run — the variables at the top of each are the
              parametric part. They also show idiomatic build123d for the LLM.
            </p>
            <p className="mt-1 text-sm text-zinc-300">
              Commodity hardware (bolts, nuts, washers, bearings) is
              deliberately not modelled here. Download a certified STEP from a
              supplier instead — hand-modelling an ISO bolt produces a worse
              part than the free certified one.
            </p>
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            {templates.map((t) => (
              <button
                key={t.key}
                type="button"
                data-testid={`template-${t.key}`}
                disabled={busy}
                onClick={() => void loadTemplate(t.key)}
                className="rounded border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-left hover:bg-zinc-800"
              >
                <span className="font-mono text-sm text-amber-400">
                  {t.key}
                </span>
                <span className="ml-2 text-sm text-zinc-300">
                  {t.description}
                </span>
                {t.teaches && (
                  <div className="mt-1 text-sm text-zinc-400">
                    teaches: {t.teaches}
                  </div>
                )}
              </button>
            ))}
            {templates.length === 0 && (
              <p className="text-sm text-zinc-300">
                Backend offline — template list unavailable.
              </p>
            )}
          </div>

          {generated && (
            <div>
              <h2 className="mb-1 text-sm font-semibold text-zinc-200">
                Template source — paste into Create and edit the variables
              </h2>
              <pre className="max-h-64 overflow-auto rounded bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
                {generated}
              </pre>
            </div>
          )}
        </div>
      )}

      {pane === "cheatsheet" && (
        <div data-testid="library-pane-cheatsheet">
          <p className="mb-3 max-w-3xl text-sm text-zinc-200">
            The load-bearing build123d cheatsheet this server expects you to
            follow: primitives, positioning, booleans, fillets, and the{" "}
            <code className="text-amber-400">result</code> contract.
          </p>
          <article className="prose-invert max-h-[75vh] overflow-auto rounded-lg border border-zinc-800 bg-zinc-900/60 p-4 text-sm text-zinc-200">
            <ReactMarkdown>{cheatsheet}</ReactMarkdown>
          </article>
        </div>
      )}

      {pane === "about" && <Build123dCard />}
    </div>
  );
}

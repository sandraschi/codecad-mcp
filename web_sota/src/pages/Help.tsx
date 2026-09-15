import { useEffect, useState } from "react";
import { BUILD123D, Build123dCard } from "../components/Build123dCard";
import { api, type Capabilities, type ToolInfo } from "../lib/api";

const TABS = [
  "Overview",
  "Getting started",
  "Tools",
  "Depot",
  "build123d",
  "Troubleshooting",
  "Docs",
] as const;

const DOC_LINKS = [
  { label: "Onboarding", href: "docs/ONBOARDING.md" },
  { label: "Install", href: "INSTALL.md" },
  { label: "Tools reference", href: "docs/TOOLS.md" },
  { label: "build123d patterns", href: "docs/BUILD123D_PATTERNS.md" },
  { label: "Configuration", href: "docs/CONFIGURATION.md" },
  { label: "Troubleshooting", href: "docs/TROUBLESHOOTING.md" },
  { label: "Changelog", href: "CHANGELOG.md" },
  { label: "LLM corpus", href: "llms-full.txt" },
];

const STEPS = [
  {
    n: 1,
    title: "Start the stack",
    body: "Run .\\start.ps1 (or double-click start.bat). Backend binds :11082, the Vite UI binds :11083, and the browser opens automatically.",
  },
  {
    n: 2,
    title: "Read the cheatsheet",
    body: "Open Library. cad_library(operation='primitives_help') returns the build123d patterns this server expects - read it before writing any source.",
  },
  {
    n: 3,
    title: "Build a part",
    body: "Open Create, paste build123d source binding the object to `result`, and press Create. The server compiles it in an isolated subprocess.",
  },
  {
    n: 4,
    title: "Validate",
    body: "cad_part(operation='validate') re-checks volume > 0 and watertightness. A part that is not watertight cannot be manufactured.",
  },
  {
    n: 5,
    title: "Export",
    body: "Open Export and pick a format. STEP is the manufacturing-grade output - that file goes to a machine shop or slicer.",
  },
  {
    n: 6,
    title: "Optional: local AI",
    body: "Install Ollama, then Chat and cad_agentic_workflow can draft parts from a sentence. Everything above works without any model.",
  },
];

const TROUBLES = [
  {
    symptom: "No 'result' defined",
    cause: "Source never bound the finished object",
    fix: "End your source with `result = <your object>`.",
  },
  {
    symptom: "Import not allowed: os",
    cause: "The AST import allowlist rejected a module",
    fix: "Only build123d, math, and numpy may be imported.",
  },
  {
    symptom: "TimeoutError after 60s",
    cause: "The subprocess execution budget was exceeded",
    fix: "Simplify the part; fewer booleans and lower tessellation.",
  },
  {
    symptom: "watertight: false",
    cause: "Non-manifold geometry",
    fix: "Prefer boolean subtraction over overlapping solids; avoid coincident faces.",
  },
  {
    symptom: "DXF export returns an error",
    cause: "No planar XY cross-section at mid-height",
    fix: "DXF needs a sectionable solid. Export STEP or STL instead.",
  },
  {
    symptom: "Fillet or chamfer compile error",
    cause: "OCCT refuses the fillet radius on this geometry",
    fix: "Reduce the radius or reorder operations so the edge is clean first.",
  },
  {
    symptom: "Chat is empty or errors",
    cause: "No local LLM is reachable",
    fix: "Start Ollama (`ollama serve`) or configure a provider on Settings.",
  },
  {
    symptom: "Dashboard shows MOCK data",
    cause: "The backend has not answered yet",
    fix: "MOCK badges clear automatically once /api/capabilities responds.",
  },
];

export default function Help() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [tools, setTools] = useState<ToolInfo[]>([]);

  useEffect(() => {
    api
      .capabilities()
      .then(setCaps)
      .catch(() => setCaps(null));
    api
      .tools()
      .then((r) => setTools(r.tools))
      .catch(() => setTools([]));
  }, []);

  return (
    <div className="p-8" data-testid="help-page">
      <h1 className="mb-4 text-xl font-bold">Help</h1>

      <div
        className="mb-6 flex flex-wrap gap-2"
        data-testid="help-tabs"
        role="tablist"
      >
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            data-testid={`help-tab-${t.toLowerCase().replace(/\s+/g, "-")}`}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              tab === t
                ? "bg-amber-500 text-zinc-950"
                : "border border-zinc-700 text-zinc-200 hover:bg-zinc-800"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Overview" && (
        <div className="max-w-3xl space-y-4" data-testid="help-panel-overview">
          <section className="rounded-lg border border-amber-500/30 bg-zinc-900/60 p-4">
            <h2 className="mb-2 text-sm font-semibold text-amber-400">
              What this is
            </h2>
            <p className="text-sm text-zinc-200">
              <strong>
                codecad-mcp makes mechanical parts from Python code.
              </strong>{" "}
              Instead of clicking around a CAD application, you (or an LLM)
              write a short build123d script. The server compiles it in an
              isolated subprocess, checks the geometry is real, and exports a{" "}
              <strong>STEP file</strong> - the format a machine shop or slicer
              accepts.
            </p>
            <pre className="mt-3 overflow-x-auto rounded bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
              {
                "from build123d import *\nresult = Box(60, 40, 5) - Pos(20, 10, 0) * Cylinder(2, 10)"
              }
            </pre>
            <p className="mt-2 text-sm text-zinc-300">
              That is the whole product: source in, manufacturable geometry out.
              The webapp is a UI for writing, validating, previewing, and
              exporting those parts.
            </p>
          </section>

          <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
            <h2 className="mb-2 text-sm font-semibold text-amber-400">
              What it is not
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-200">
              <li>Not a CAD GUI. There is no sketch canvas or feature tree.</li>
              <li>
                Not a mesh editor. It works on exact BREP solids via OCCT, not
                polygons.
              </li>
              <li>
                Not a cloud service. It runs locally; the only network calls are
                to a local LLM on your own machine.
              </li>
              <li>Not an assembly tool. One part per depot entry in v0.1.</li>
            </ul>
          </section>

          <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
            <h2 className="mb-2 text-sm font-semibold text-amber-400">
              Architecture
            </h2>
            <pre className="overflow-x-auto rounded bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
              {`MCP client / browser
   |  stdio  or  HTTP /mcp
FastMCP 3.4.4  +  FastAPI :11082
   |  subprocess: python -I -m codecad_mcp.runner
Runner  ->  build123d  ->  OCCT 7.9.3
   |  STEP / STL / 3MF / DXF / GLTF / SVG
Depot:  parts/<id>/vN.py + vN.step  +  parts/codecad.db`}
            </pre>
            <p className="mt-2 text-sm text-zinc-300">
              Part source never runs in the server process. It executes in a
              jailed subprocess with an import allowlist and a 60s budget.
            </p>
          </section>

          <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
            <h2 className="mb-2 text-sm font-semibold text-amber-400">
              Ports and live status
            </h2>
            <table className="w-full text-sm">
              <tbody>
                <tr className="border-b border-zinc-800/60">
                  <td className="py-2 pr-4 font-mono text-amber-400">11082</td>
                  <td className="py-2 text-zinc-200">
                    Backend - REST /api/* and MCP HTTP /mcp
                  </td>
                </tr>
                <tr>
                  <td className="py-2 pr-4 font-mono text-amber-400">11083</td>
                  <td className="py-2 text-zinc-200">
                    Frontend - Vite dev server
                  </td>
                </tr>
              </tbody>
            </table>
            {caps ? (
              <p
                className="mt-3 text-sm text-zinc-200"
                data-testid="help-capabilities"
              >
                Live: {caps.server.name} v{caps.server.version} -{" "}
                {caps.tool_surface.total} tools (
                {caps.tool_surface.portmanteau_count} portmanteau) - transport{" "}
                {caps.runtime.transport} - sampling{" "}
                {caps.features.sampling ? "on" : "off"}
              </p>
            ) : (
              <p
                className="mt-3 text-sm text-zinc-200"
                data-testid="help-capabilities"
              >
                Backend offline - start it with <code>.\start.ps1</code>.
              </p>
            )}
          </section>
        </div>
      )}

      {tab === "Getting started" && (
        <div
          className="max-w-3xl space-y-3"
          data-testid="help-panel-getting-started"
        >
          {STEPS.map((s) => (
            <section
              key={s.n}
              className="flex gap-4 rounded-lg border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-zinc-950">
                {s.n}
              </span>
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  {s.title}
                </h3>
                <p className="text-sm text-zinc-300">{s.body}</p>
              </div>
            </section>
          ))}
          <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
            <h3 className="mb-2 text-sm font-semibold text-amber-400">
              First run sanity check
            </h3>
            <p className="text-sm text-zinc-200">
              Dashboard shows a green backend dot and MOCK badges disappear. If
              badges stay, the backend is not answering on :11082.
            </p>
          </section>
        </div>
      )}

      {tab === "Tools" && (
        <div className="space-y-3" data-testid="help-panel-tools">
          <p className="text-sm text-zinc-300">
            {tools.length} tools registered right now (live from the server -
            this list is not hardcoded).
          </p>
          <div className="grid gap-2 md:grid-cols-2">
            {tools.map((t) => (
              <div
                key={t.name}
                className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3"
              >
                <div className="font-mono text-sm text-amber-400">{t.name}</div>
                <div className="mt-1 text-sm text-zinc-300">
                  {t.description?.slice(0, 220) || "no description"}
                </div>
              </div>
            ))}
            {tools.length === 0 && (
              <p className="text-sm text-zinc-300">
                Backend offline - tool list unavailable.
              </p>
            )}
          </div>
        </div>
      )}

      {tab === "Depot" && (
        <div className="max-w-3xl space-y-4" data-testid="help-panel-depot">
          <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
            <h2 className="mb-2 text-sm font-semibold text-amber-400">
              What the depot is
            </h2>
            <p className="text-sm text-zinc-200">
              The depot is <strong>your parts, on disk</strong>. Every part you
              create becomes one folder containing its versioned Python source
              and its exported STEP, plus one row in a small SQLite index.
            </p>
            <pre className="mt-3 overflow-x-auto rounded bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
              {`parts/
  codecad.db            SQLite index: id, name, version, paths, volume, mass
  3f9a1c2b7e01/         one folder per part (the id)
    v1.py               the build123d source you sent
    v1.step             the BREP export
    v2.py               after an edit -> version chain
    v2.step
  _pending/             scratch dirs during compilation (transient)`}
            </pre>
          </section>
          <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
            <h2 className="mb-2 text-sm font-semibold text-amber-400">
              How parts get in there
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-200">
              <li>
                <code className="text-amber-400">
                  cad_part(operation=&quot;create&quot;)
                </code>{" "}
                - new part, starts at v1.
              </li>
              <li>
                <code className="text-amber-400">
                  cad_part(operation=&quot;edit&quot;)
                </code>{" "}
                - new version of an existing part (vN+1); old versions are kept.
              </li>
              <li>
                <code className="text-amber-400">cad_agentic_workflow</code> -
                an LLM drafts source and the successful attempt is stored.
              </li>
              <li>
                Tests and probes also write parts - that is why a fresh clone
                can show a populated depot.
              </li>
            </ul>
            <p className="mt-3 text-sm text-zinc-300">
              The depot is gitignored: it is your local work product, not source
              code. Deleting <code>parts/</code> is safe and only loses your
              parts.
            </p>
          </section>
        </div>
      )}

      {tab === "build123d" && <Build123dCard />}

      {tab === "Troubleshooting" && (
        <div className="space-y-2" data-testid="help-panel-troubleshooting">
          {TROUBLES.map((t) => (
            <div
              key={t.symptom}
              className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3"
            >
              <div className="font-mono text-sm text-amber-400">
                {t.symptom}
              </div>
              <div className="mt-1 text-sm text-zinc-300">
                <strong className="text-zinc-200">Cause:</strong> {t.cause}
              </div>
              <div className="text-sm text-zinc-300">
                <strong className="text-zinc-200">Fix:</strong> {t.fix}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "Docs" && (
        <div className="max-w-3xl space-y-4" data-testid="help-panel-docs">
          <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
            <h2 className="mb-2 text-sm font-semibold text-amber-400">
              In this repo
            </h2>
            <div className="flex flex-wrap gap-2" data-testid="help-doc-links">
              {DOC_LINKS.map((d) => (
                <a
                  key={d.href}
                  href={`/${d.href}`}
                  target="_blank"
                  rel="noreferrer"
                  data-testid={`help-doc-${d.label.toLowerCase().replace(/\s+/g, "-")}`}
                  className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
                >
                  {d.label}
                </a>
              ))}
            </div>
          </section>
          <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
            <h2 className="mb-2 text-sm font-semibold text-amber-400">
              Upstream
            </h2>
            <div className="flex flex-wrap gap-2">
              <a
                href={BUILD123D.docs}
                target="_blank"
                rel="noreferrer"
                className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
              >
                build123d docs
              </a>
              <a
                href={BUILD123D.repo}
                target="_blank"
                rel="noreferrer"
                className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
              >
                build123d on GitHub
              </a>
              <a
                href="https://dev.opencascade.org/"
                target="_blank"
                rel="noreferrer"
                className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
              >
                OpenCascade (OCCT)
              </a>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

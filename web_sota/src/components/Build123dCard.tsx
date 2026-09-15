/**
 * build123d info card - provenance, usage, limits, community.
 *
 * Every fact below was read from the installed package metadata
 * (`importlib.metadata`) rather than written from memory:
 *   build123d 0.11.1, Apache-2.0, Roger Maitland (gumyr)
 *   cadquery-ocp-novtk 7.9.3.1.1 -> OCCT 7.9.3, Apache-2.0
 *   trimesh 5.0.0, MIT
 */

export const BUILD123D = {
  name: "build123d",
  version: "0.11.1",
  license: "Apache-2.0",
  author: "Roger Maitland (gumyr)",
  summary: "A python CAD programming library",
  repo: "https://github.com/gumyr/build123d",
  docs: "https://build123d.readthedocs.io/en/latest/index.html",
  issues: "https://github.com/gumyr/build123d/issues",
  citation: "https://doi.org/10.5281/zenodo.14872323",
  kernel: "OCCT 7.9.3 (via cadquery-ocp-novtk 7.9.3.1.1, Apache-2.0)",
  lineage:
    "Successor to CadQuery - same OCCT kernel, a cleaner Python-first API",
  installSize: "~250 MB (the OCP/OCCT wheel dominates)",
} as const;

const USAGE = `from build123d import *

# Sketches -> solids, or primitives + booleans
base = Box(60, 40, 5)
holes = [
    Pos(x, y, 0) * Cylinder(2, 20)
    for x in (-20, 20)
    for y in (-12, 12)
]
result = base - holes          # \`result\` is the contract with codecad-mcp
`;

const LIMITS: { limit: string; detail: string }[] = [
  {
    limit: "Procedural, not parametric history",
    detail:
      "There is no feature tree or constraint solver to edit later. Re-running the script rebuilds the part from scratch; changing a dimension means editing code.",
  },
  {
    limit: "Assemblies are immature",
    detail:
      "Multi-part assembly support is still maturing upstream. codecad-mcp is single-part per depot entry by design in v0.1.",
  },
  {
    limit: "Fillets and chamfers can fail",
    detail:
      "OCCT fillets fail on tight or tangent geometry. Errors surface as compile failures you must iterate on - that is what cad_agentic_workflow retries.",
  },
  {
    limit: "No 3MF or DXF function exporters in 0.11",
    detail:
      "0.11 ships export_step / export_stl / export_gltf / export_brep only. codecad-mcp writes 3MF itself and uses section() + ExportDXF for DXF.",
  },
  {
    limit: "STEP import is static",
    detail:
      "import_step returns dumb geometry. You cannot round-trip a STEP file back into editable build123d source.",
  },
  {
    limit: "Heavy dependency",
    detail:
      "The OCP/OCCT wheel is ~250 MB. First `uv sync` is slow; it is not a lightweight library.",
  },
  {
    limit: "Preview rendering is a fallback",
    detail:
      "cad_render projects an STL mesh to a PNG - no GPU/OpenGL. It is a silhouette, not a shaded model. OCP offscreen rendering is on the roadmap.",
  },
  {
    limit: "No dimension annotation",
    detail:
      "The technical_drawing export produces orthographic SVG views without dimensions. Measurement must be read from the model or a real CAD tool.",
  },
];

const COMMUNITY: { label: string; href: string; note: string }[] = [
  {
    label: "GitHub repository",
    href: "https://github.com/gumyr/build123d",
    note: "Source, releases, changelog",
  },
  {
    label: "Issues and discussions",
    href: "https://github.com/gumyr/build123d/issues",
    note: "Bug reports; the maintainer is responsive",
  },
  {
    label: "Documentation",
    href: "https://build123d.readthedocs.io/en/latest/index.html",
    note: "API reference and examples",
  },
  {
    label: "Discord",
    href: "https://github.com/gumyr/build123d#readme",
    note: "Invite link lives in the repo README",
  },
  {
    label: "Citation (Zenodo)",
    href: "https://doi.org/10.5281/zenodo.14872323",
    note: "Cite build123d in academic work",
  },
];

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-2 border-b border-zinc-800/60 py-1.5 last:border-0">
      <span className="w-40 shrink-0 text-sm text-zinc-300">{label}</span>
      <span className="font-mono text-sm text-zinc-100">{value}</span>
    </div>
  );
}

export function Build123dCard() {
  return (
    <div className="space-y-4" data-testid="build123d-card">
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-3 text-sm font-semibold text-amber-400">
          Provenance
        </h2>
        <Field
          label="Library"
          value={`${BUILD123D.name} ${BUILD123D.version}`}
        />
        <Field label="Summary" value={BUILD123D.summary} />
        <Field label="Author" value={BUILD123D.author} />
        <Field label="License" value={BUILD123D.license} />
        <Field label="Geometry kernel" value={BUILD123D.kernel} />
        <Field label="Lineage" value={BUILD123D.lineage} />
        <Field label="Install size" value={BUILD123D.installSize} />
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href={BUILD123D.repo}
            target="_blank"
            rel="noreferrer"
            data-testid="build123d-repo"
            className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
          >
            GitHub
          </a>
          <a
            href={BUILD123D.docs}
            target="_blank"
            rel="noreferrer"
            data-testid="build123d-docs"
            className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
          >
            Docs
          </a>
          <a
            href={BUILD123D.issues}
            target="_blank"
            rel="noreferrer"
            className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
          >
            Issues
          </a>
          <a
            href={BUILD123D.citation}
            target="_blank"
            rel="noreferrer"
            className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
          >
            Cite
          </a>
        </div>
      </section>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-3 text-sm font-semibold text-amber-400">
          How you use it here
        </h2>
        <p className="mb-2 text-sm text-zinc-200">
          You never import build123d yourself. You send source to{" "}
          <code className="text-amber-400">cad_part</code>, and the server runs
          it in an isolated <code className="text-amber-400">python -I</code>{" "}
          subprocess. Two rules: import only build123d / math / numpy, and bind
          the finished object to the name{" "}
          <code className="text-amber-400">result</code>.
        </p>
        <pre className="overflow-x-auto rounded bg-zinc-950 p-3 font-mono text-sm text-zinc-200">
          {USAGE}
        </pre>
      </section>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-3 text-sm font-semibold text-amber-400">
          Limits worth knowing
        </h2>
        <div className="space-y-2">
          {LIMITS.map((l) => (
            <div key={l.limit} className="rounded bg-zinc-800/40 px-3 py-2">
              <div className="text-sm font-semibold text-zinc-100">
                {l.limit}
              </div>
              <div className="text-sm text-zinc-300">{l.detail}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="mb-3 text-sm font-semibold text-amber-400">Community</h2>
        <div className="space-y-1">
          {COMMUNITY.map((c) => (
            <a
              key={c.label}
              href={c.href}
              target="_blank"
              rel="noreferrer"
              className="flex flex-wrap items-baseline gap-2 rounded px-2 py-1.5 hover:bg-zinc-800/60"
            >
              <span className="w-48 shrink-0 text-sm font-semibold text-zinc-100">
                {c.label}
              </span>
              <span className="text-sm text-zinc-300">{c.note}</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

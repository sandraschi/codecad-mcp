export default function Help() {
  return (
    <div className="max-w-3xl space-y-6 p-8" data-testid="help-page">
      <h1 className="text-xl font-bold">Help</h1>
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="font-semibold text-amber-400">Architecture</h2>
        <p className="mt-2 text-sm text-zinc-300">
          Backend: FastAPI + FastMCP 3.4.4 on port <code className="text-amber-400">11082</code>, MCP at{" "}
          <code className="text-amber-400">/mcp</code>. Parts execute in an isolated{" "}
          <code className="text-amber-400">python -I</code> subprocess with an import allowlist
          (build123d/math/numpy) and a 60s timeout. Depot: SQLite + versioned files in{" "}
          <code className="text-amber-400">parts/</code>.
        </p>
      </section>
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="font-semibold text-amber-400">Writing part source</h2>
        <p className="mt-2 text-sm text-zinc-300">
          Read the Library page (cheatsheet) first. Source must import build123d and bind the final
          object to <code className="text-amber-400">result</code>. Units are millimetres. Fillets,
          holes, and booleans: see docs/BUILD123D_PATTERNS.md.
        </p>
      </section>
      <section className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-4">
        <h2 className="font-semibold text-amber-400">Troubleshooting</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">
          <li><code>No 'result' defined</code> — bind your part to <code>result</code>.</li>
          <li><code>Import not allowed</code> — only build123d/math/numpy.</li>
          <li><code>TimeoutError</code> — simplify; the 60s budget is enforced.</li>
          <li><code>watertight: false</code> — non-manifold geometry; prefer boolean subtraction.</li>
          <li>Empty chat — Ollama down; backend sends think:false automatically.</li>
        </ul>
      </section>
    </div>
  );
}

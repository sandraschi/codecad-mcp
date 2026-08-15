# CLAUDE.md — codecad-mcp

Parametric CAD via build123d (FastMCP 3.4.4+, ports 11082/11083).

Behavioral rules inherited from `C:\Users\sandr\.claude\CLAUDE.md` (fleet global).

## Repo-specific rules

- User part source executes ONLY in the isolated runner subprocess
  (`python -I -m codecad_mcp.runner`): AST import allowlist
  (build123d/math/numpy), jailed workdir, 60s timeout. Never `exec` in-process.
- build123d 0.11 API: exporters are functions (`export_step`, `export_stl`,
  `export_3mf`, `export_dxf`, `export_gltf`). Re-imported shapes must be
  wrapped in `Compound` before export. `bounding_box` and `min/max/size` are
  methods in 0.11.
- Read `docs/BUILD123D_PATTERNS.md` before generating build123d source.
- Portmanteau pattern: extend existing `cad_*` tools; no new atomic tools
  without an operation enum.
- Return `{success, message, ...}`; failures carry `error_type` + where
  actionable `recovery_options`.
- The skill (`skills/codecad-expert/SKILL.md`) mirrors the tool guide — keep
  it in sync.

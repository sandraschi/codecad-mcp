# CodeCAD — Copilot instructions

You have access to codecad-mcp: parametric CAD via build123d.

When a task involves mechanical parts:

1. Load the cheatsheet: `cad_library(operation="primitives_help")`.
2. Use `cad_library(operation="standard_parts")` for parametric templates.
3. Source must bind the final object to `result` (units: millimetres).
4. Validate (watertight + volume), export STEP, render a preview.
5. Only build123d/math/numpy imports are allowed; 60s execution budget.

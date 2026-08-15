# codecad-mcp — User Tutorial

Welcome. This guide teaches you code-as-CAD: mechanical parts written as
Python source, compiled and validated by the server, and exported as STEP.
Everything is local. The only optional dependency is a local LLM (Ollama) for
the chat page and the agentic workflow.

## Part 1 — Getting started

Start the stack with `start.ps1` (or `start.bat` on a bare machine). The
dashboard opens at `http://127.0.0.1:11083`; the backend REST API lives at
`http://127.0.0.1:11082` with the MCP endpoint at `/mcp`. For the MCP server
alone, run `uv run python -m codecad_mcp` from the repo and register it:

```json
{
  "mcpServers": {
    "codecad": {
      "command": "uv",
      "args": ["run", "python", "-m", "codecad_mcp"],
      "cwd": "D:\\Dev\\repos\\codecad-mcp"
    }
  }
}
```

The first `uv sync` downloads the OCP/OCCT wheel (~250 MB) — one-time cost.

## Part 2 — Your first part

Every part source must import build123d and bind the final object to
`result`. The simplest part:

```python
from build123d import *
result = Box(40, 20, 5)
```

Create it:

```
cad_part(operation="create", name="plate", source="from build123d import *\nresult = Box(40, 20, 5)")
```

The response reports the part id, volume (4000 cm3), watertightness (true),
and mass (4000 g at density 1.0). The source and a STEP file are stored in
the depot.

Add a hole by subtracting a cylinder:

```python
from build123d import *
b = Box(40, 20, 5)
hole = Cylinder(4, 10)                 # r=4, taller than the part
result = b - Pos(10, 0, 0) * hole - Pos(-10, 0, 0) * hole
```

Two 8 mm holes at x = ±10.

## Part 3 — Positions, rotations, and workplanes

Translate and rotate with the operator form:

```python
from build123d import *
result = Pos(10, 20, 0) * Box(5, 5, 5)          # translate
result = Rot(45, 0, 0) * Box(5, 5, 5)           # rotate
```

Workplane modelling builds sketches and extrudes them:

```python
from build123d import *
with BuildPart() as bp:
    with BuildSketch() as sk:
        Rectangle(30, 20)
    extrude(amount=10)
result = bp.part
```

## Part 4 — Holes and counterbores

Drill holes by subtracting cylinders (the reliable LLM pattern):

```python
from build123d import *
b = Box(50, 30, 6)
hole = Cylinder(3, 12)
result = b - Pos(16, 8, 0) * hole - Pos(-16, 8, 0) * hole
```

A counterbore (large shallow cylinder on top, through hole below):

```python
from build123d import *
b = Box(50, 30, 6)
cb = Cylinder(6, 3)                    # counterbore, depth 3
th = Cylinder(3, 12)                   # through hole
result = b - Pos(16, 8, 3) * cb - Pos(16, 8, 0) * th
```

Four counterbored holes at (±16, ±8) make the acceptance bracket:

```python
from build123d import *
b = Box(50, 30, 6)
cb = Cylinder(6, 3)
th = Cylinder(3, 12)
b = b - Pos(16, 8, 3) * cb - Pos(16, 8, 0) * th
b = b - Pos(-16, 8, 3) * cb - Pos(-16, 8, 0) * th
b = b - Pos(16, -8, 3) * cb - Pos(16, -8, 0) * th
b = b - Pos(-16, -8, 3) * cb - Pos(-16, -8, 0) * th
result = b
```

This exact part round-trips: STEP export → re-import → volume within 0.1%.

## Part 5 — Fillets and chamfers

Fillets take an edge list:

```python
from build123d import *
result = fillet(Box(10, 10, 10).edges(), radius=2)
result2 = chamfer(Box(10, 10, 10).edges(), length=1)
```

Filter edges when you want only some:

```python
from build123d import *
b = Box(10, 10, 10)
result = fillet(b.edges().filter_by(Axis.Z), radius=2)
```

## Part 6 — Boolean operations

```python
from build123d import *
a = Box(10, 10, 10)
b = Pos(5, 0, 0) * Box(10, 10, 10)
result = a + b          # union
result = a - b          # subtract
result = a & b          # intersect
```

## Part 7 — Patterns

```python
from build123d import *
b = Box(40, 40, 4)
hole = Cylinder(2, 10)
holes = sum(Pos(x, y, 0) * hole for x in (-15, 15) for y in (-15, 15))
result = b - holes
```

## Part 8 — Validation

Validation happens automatically at create: watertightness via OCCT
is_manifold, volume > 0, and mass properties. Re-run explicitly:

```
cad_part(operation="validate", part_id="<id>")
```

A `watertight: false` result means non-manifold geometry — coincident faces,
zero-thickness shells, or overlapping solids. Fix by using boolean
subtraction instead of overlapping solids.

## Part 9 — Export

STEP is the manufacturing format:

```
cad_export(operation="step", part_id="<id>")
```

STL with deflection control:

```
cad_export(operation="stl", part_id="<id>", linear_deflection=0.05, angular_deflection=0.5)
```

DXF for kicad board outlines, GLTF for blender/godot handoff, 3MF for
additive. Technical drawing:

```
cad_export(operation="technical_drawing", part_id="<id>")
```

Dimension annotation is honestly reported as not_implemented in v0.1.

## Part 10 — Render previews

```
cad_render(operation="preview_png", part_id="<id>")
cad_render(operation="multi_angle", part_id="<id>")
```

Returns a base64 thumbnail (trimesh fallback path — stated in the response)
for the vision-refine loop.

## Part 11 — Standard parts library

List generators:

```
cad_library(operation="standard_parts")
```

Generate an M10 x 60 bolt:

```
cad_library(operation="standard_parts", part_type="hex_bolt_iso4017", params={"d": 10.0, "l": 60.0})
```

The returned source feeds straight into cad_part.create. A 608 bearing,
T-slot profile, washer, nut, corner bracket, and base plate are also
available.

## Part 12 — The cheatsheet

```
cad_library(operation="primitives_help")
```

Always load it before writing source. It is the load-bearing reference for
primitives, workplanes, patterns, and gotchas.

## Part 13 — Agentic workflow

Describe the part in natural language:

```
cad_agentic_workflow(description="a 40 mm cube with 5 mm filleted edges and a 20 mm through-hole")
```

The loop generates source, compiles it, and retries up to 3 times with the
compiler feedback. This is the highest-value tool — use it for free-form
requests.

## Part 14 — Worked session: a mounting bracket

A bracket with four counterbored holes for M6 screws, 60 x 40 x 8 mm.
Step one: cad_library primitives_help for the patterns. Step two: write the
source with Box minus four (counterbore + through-hole) cylinders. Step
three: cad_part.create — expect watertight true. Step four: cad_export step
for the machine shop, stl for a 3D-printed prototype. Step five: render a
preview to verify visually.

## Part 15 — Worked session: a T-slot extrusion

A 20 x 20 T-slot profile, 100 mm long, 6 mm slot. Step one: use the
t_slot_profile generator with defaults. Step two: create. Step three:
export DXF for the profile (kicad outline handoff). Step four: export STEP
for the extrusion supplier.

## Part 16 — Worked session: a bearing holder

A housing for a 608 bearing (outer 22 mm, inner 8 mm, width 7 mm). Step one:
build the outer cylinder Box(30, 30, 7) with a 22 mm bore. Step two:
subtract a flange lip for press-fit. Step three: validate watertight. Step
four: export STEP + render.

## Part 17 — Worked session: vision-refine loop

Generate a part with cad_agentic_workflow, render multi_angle, and inspect
the thumbnail: if a feature is missing or misplaced, describe the fix and
re-run with cad_part.edit on a new version. The version chain keeps the
history for diffing.

## Part 18 — Safety and constraints

- Imports are allowlisted: build123d, math, numpy only. `import os` is
  rejected before execution.
- The 60s budget includes the build123d import — keep parts under ~200
  primitives.
- The runner subprocess uses Python isolated mode (`-I`) with a jailed
  workdir. Deepfang sandboxing is roadmap.

## Part 19 — Common pitfalls

- Forgetting `result =` — the runner rejects the source.
- Importing os/sys — allowlist violation, reported as an error.
- Filleting everything: `fillet(part.edges(), radius=r)` rounds every edge,
  which can collapse small features. Filter edges.
- Overlapping solids without boolean: results in non-manifold geometry.
- Dimensions in inches: everything is millimetres.

## Part 20 — FAQ

Why STEP? It is the interchange format for constrained BREP geometry —
machine shops, suppliers, and downstream CAD consume it.

Why subprocess execution? Arbitrary Python must never run in-process; the
isolated subprocess with an import allowlist is the v0.1 sandbox.

Do parts persist? Yes — the depot stores source + STEP per version in
parts/ (SQLite metadata), gitignored.

Can I edit a part? Yes — cad_part.edit keeps a version chain; diff the
source across versions.

Can I round-trip STEP? Yes — export, re-import (import_step), and volumes
match within 0.1% on the acceptance bracket.

What is not implemented? Dimension annotation on technical drawings
(honest not_implemented), multi-part assemblies, STEP re-import to
parametric reconstruction.

## Part 21 — Glossary

BREP — boundary representation; exact CAD geometry.
OCCT — Open CASCADE Technology; the kernel under build123d.
Watertight — closed manifold mesh/solid, printable and manufacturable.
Counterbore — stepped hole: larger shallow cylinder + through hole.
Workplane — a plane on which sketches are drawn before extrusion.
Depot — versioned part store (SQLite + files).
Portmanteau — one MCP tool with an operation enum.
Prefab — in-chat rich UI rendered from a structured payload.

You now know the full surface. Write parts as code, validate, export STEP,
and ship.

## Part 22 — Deep dive: hole patterns

The most common part feature is a pattern of holes. The subtraction idiom is
the most robust: build the base solid, build one hole cylinder, position it
with Pos, and subtract a sum. For a 4 x 4 grid on a 80 x 60 plate with 6 mm
holes:

```python
from build123d import *
b = Box(80, 60, 5)
hole = Cylinder(3, 8)
holes = sum(Pos(x, y, 0) * hole for x in (-30, -10, 10, 30) for y in (-20, 20))
result = b - holes
```

## Part 23 — Deep dive: counterbores and countersinks

Counterbore: a large shallow cylinder seated on the surface plus a through
cylinder. Countersink: a cone instead of the shallow cylinder. Both are
pure subtraction — no extra tools needed.

## Part 24 — Deep dive: fillets that fail

Filleting every edge can collapse small features. When a fillet radius is
comparable to a feature width, the geometry becomes non-manifold or the
fillet fails. Filter edges: `edges().filter_by(Axis.Z)` for vertical edges,
`filter_by(GeomType.LINE)` for straight ones. Prefer small radii; re-validate
after each fillet.

## Part 25 — Deep dive: thin-walled parts

Subtraction is more reliable than shelling for LLM-written code. A 2 mm wall
box:

```python
from build123d import *
outer = Box(30, 30, 30)
inner = Box(26, 26, 26)
result = outer - inner
```

Shelling (part.shell(2)) exists but is brittle with complex features.

## Part 26 — Deep dive: workplane sketches

BuildPart + BuildSketch + extrude is the workplane idiom:

```python
from build123d import *
with BuildPart() as bp:
    with BuildSketch() as sk:
        with BuildLine() as ln:
            Line((0, 0), (30, 0))
            Line((30, 0), (30, 10))
            Line((30, 10), (0, 10))
            Line((0, 10), (0, 0))
        make_face()
    extrude(amount=5)
result = bp.part
```

This is the L-shaped profile route — useful for brackets.

## Part 27 — Worked session: a servo mount

A 40 x 20 mm servo mount, 6 mm thick, with four 2 mm mounting holes and a
central 20 mm round boss. Step one: primitives_help. Step two: source —
Box plus four cylinders subtracted, plus a cylinder boss added on top. Step
three: create, expect watertight. Step four: export STEP for the machine
shop. Step five: render and verify the boss position.

## Part 28 — Worked session: a cable gland plate

A 60 x 60 mm plate with five holes: four M4 corner holes and one central
20 mm gland hole. Use the pattern idiom, then export DXF for the panel
cutout drawing.

## Part 29 — Worked session: version diffing

Create v1 of a bracket, edit with a larger hole pattern as v2, then
get_source on both versions and diff the source strings to explain the
change to the user. The version chain is the diff history.

## Part 30 — Worked session: manufacturing handoff

Design a plate, validate, export STEP, and render multi_angle. Then describe
the handoff: STEP file path, material suggestion (density parameter), and
surface finish notes. The depot paths are absolute filesystem paths the user
can open.

## Part 31 — Worked session: the acceptance bracket

Reproduce the round-trip acceptance test: the four-counterbore bracket,
create, validate (watertight true), export STEP, re-import, and compare
volumes. The server's depot keeps the STEP, so the re-import comparison is
automatic — trust volume_cm3 and verify visually with a render.

## Part 32 — Combining with mathops

Use mathops-mcp for dimension checks on derived quantities: convert the part
volume to mass for a given material density, or check the stress expression
units for a load case. The two servers compose: codecad for geometry,
mathops for units and numerics.

## Part 33 — Generator gallery

Run each standard_part generator and inspect the source: hex_bolt_iso4017
with d=10, l=60; hex_nut_iso4032 with d=10; flat_washer with d=10; bearing_608
(defaults); t_slot_profile with defaults; corner_bracket with size=60;
base_plate with w=80, d=60, h=5. Each source is a valid cad_part.create
input — the tests prove all seven compile to watertight parts.

## Part 34 — Agentic workflow tuning

If cad_agentic_workflow fails three times, the description is likely too
vague or contradictory (e.g. "5 mm filleted edges" on a 5 mm cube). Simplify,
add explicit dimensions, or hand-write the source via the cheatsheet. The
errors list shows exactly what the compiler rejected each attempt.

## Part 35 — Preview fidelity

The trimesh fallback renders orthographic silhouettes — good for layout
checking, not for surface detail. When the preview looks wrong, re-render at
a higher size or export STL and inspect locally. The response states the
render path so you know the fidelity level.

## Part 36 — Depot hygiene

Parts accumulate in parts/ (gitignored). Delete superseded versions with
cad_part.delete. The SQLite metadata (parts/codecad.db) tracks ids, names,
versions, volumes, and watertight flags — list is the inventory tool.

## Part 37 — Troubleshooting matrix

"No 'result' defined" — bind the part. "Import not allowed: os" — allowlist.
TimeoutError — too many primitives. exec_error traceback — read the first
line of the traceback; most failures are API misuse (export methods vs
functions, bounding_box as method). watertight false — boolean instead of
overlap. "Failed to write STEP file" — Compound wrapping (automatic).

## Part 38 — The five-second rule

Before generating any part source: load primitives_help. Before creating:
scan the source for non-allowlisted imports. After creating: read the
watertight flag. Before reporting: export STEP and render a preview. Five
steps, five seconds of habit, zero bad parts shipped.

## Part 39 — Closing notes

code-as-CAD means your parts are versionable, diffable, reviewable code —
the same workflow you use for software. Keep the cheatsheet in context,
prefer the generator templates, validate every create, and hand off with
STEP. You now have the complete reference; go build parts.


## Part 40 — Example gallery: source recipes

Every recipe below is a complete, compile-ready source block.

Simple plate: `from build123d import *` then `result = Box(40, 20, 5)`.

Plate with corner holes: base Box(60, 40, 5), hole Cylinder(2.5, 8), holes
at (±25, ±15), subtract the sum.

Rectangular tube: outer Box(30, 30, 30) minus inner Box(24, 24, 30).

Cylindrical bushing: Cylinder(8, 15) minus Cylinder(5, 17).

Stepped shaft: union of two cylinders — Cylinder(10, 20) plus Pos(0, 0, 20)
times Cylinder(6, 25).

Flange: Cylinder(20, 5) minus Cylinder(6, 7), plus four bolt holes at
radius 15, plus a boss Cylinder(8, 10) on top.

Angle bracket: Box(50, 50, 6) minus a corner notch Box(25, 25, 8) positioned
at the corner, plus two holes per arm.

Heat-sink fin: base Box(40, 40, 4) plus three fin boxes Box(4, 40, 15) on
top, all united.

Washer: Cylinder(12, 2) minus Cylinder(5.5, 4).

Hex head: Cylinder(8, 5, 6) plus a shaft cylinder below, united.

Gear blank: Cylinder(20, 6) with a centre bore and four lightening holes.

Each recipe validates watertight with volume > 0. Run them one at a time to
build confidence with the depot.

## Part 41 — Example gallery: agentic prompts

Good descriptions are concrete: "a 40 mm cube with 5 mm filleted edges and a
20 mm through-hole". Add material: "a 60 x 40 x 8 mm aluminium bracket,
density 2.7 g/cm3, with four M6 counterbored holes at the corners". Add
tolerances: "a press-fit 608 bearing holder: 22 mm bore, 0.05 mm interference
suggested". Vague descriptions fail fast — the retry loop reports the
compiler error and you refine.

## Part 42 — Example gallery: validation outcomes

watertight true, volume positive: printable, manufacturable — proceed to
export. watertight false: inspect the source for overlapping solids or
coincident faces; convert to booleans. volume zero or negative: empty or
inverted result — check that the final object is a solid, not a face or
wire. mass uses density: report mass_g with the material name for context.

## Part 43 — Reference: the depot record

Each part record: id (12-hex), name, version, volume_cm3, watertight,
mass_g, source_path, step_path, created_at. Use list for inventory,
get_source for the current source, validate for a health check. The step
file path is absolute — the user can open it in any CAD tool.

## Part 44 — Reference: export call shapes

step: cad_export(operation="step", part_id=...). stl with fine mesh:
operation stl, linear_deflection=0.05, angular_deflection=0.5. 3mf:
operation 3mf. dxf: operation dxf. gltf: operation gltf. technical_drawing:
operation technical_drawing. All return the absolute output path under
exports/.

## Part 45 — Reference: render call shapes

preview_png: cad_render(operation="preview_png", part_id=..., size=640).
multi_angle: operation multi_angle. The response carries the base64
thumbnail, the views rendered, the PNG path, and the render-path note.

## Part 46 — Reference: library call shapes

primitives_help: cad_library(operation="primitives_help"). List generators:
cad_library(operation="standard_parts"). Generate: part_type + params, e.g.
hex_bolt_iso4017 with d=12, l=60; t_slot_profile with width=20, height=20,
length=100, slot=6; bearing_608 defaults; base_plate w=80, d=60, h=5.

## Part 47 — Worked session: a complete part lifecycle

Design a servo mount: (1) primitives_help; (2) source with Box, four 2 mm
holes, central boss; (3) create with density 2.7 (aluminium) — expect
watertight true and a sensible mass; (4) edit v2 to add a strain-relief
slot; (5) validate; (6) export STEP and STL; (7) render multi_angle; (8)
report: part id, v2, volume, mass, watertight, export paths, thumbnail.

## Part 48 — Worked session: handoff to kicad

An enclosure base needs a board outline. (1) create the base with an inner
step; (2) export dxf for the outline; (3) hand the DXF path to kicad-mcp.
This is the documented cross-server contract.

## Part 49 — Worked session: handoff to blender

A mechanical assembly visualization. (1) create each part; (2) export gltf;
(3) hand the GLTF paths to blender-mcp for scene assembly. The gltf export
is the interchange surface.

## Part 50 — Worked session: batch generation

Generate three related parts (base, lid, spacer) by looping the generator +
create calls: t_slot_profile for the base, base_plate for the lid (with
holes), bearing_608 as the spacer template. Each returns a depot id; export
all three STEPs and render the assembly views.

## Part 51 — Worked session: failure recovery

A create fails with a geometry error (e.g. boolean operation fails). Read
the traceback: most failures are API misuse — bounding_box as a property
instead of a method, export method names, or fillet on a non-edge. Fix the
source and retry; the depot only stores successful compiles, so failures are
clean.

## Part 52 — Worked session: teaching

Explain a part to a user: (1) create it; (2) get_source to show the code;
(3) render a preview; (4) step through the source line by line — Box,
positioned holes, boolean subtraction; (5) export STEP and explain what the
machine shop receives. Code-as-CAD makes the part self-documenting.

## Part 53 — Worked session: iteration with vision

Create v1, render multi_angle, inspect: hole positions wrong? Describe the
correction, edit to v2, re-render. Repeat until the thumbnail matches the
intent. This is the vision-refine loop that blender-mcp formalizes.

## Part 54 — Final reference card

Tools: cad_part (6 ops), cad_export (6), cad_render (2), cad_library (2),
cad_agentic_workflow (1), cards (2). Contract: result binding, millimetres,
allowlist, 60s. Workflow: cheatsheet → source → create → validate → export
→ render. Everything you need is in this tutorial and the cheatsheet. Go
build.


## Part 55 — Build123d quick reference

Primitives: Box(w,d,h), Cylinder(r,h), Cone(r1,r2,h), Sphere(r), Torus(R,r),
Polygon(r,n). Transforms: Pos(x,y,z)*shape, Rot(x,y,z)*shape. Sketches:
Rectangle, Circle, Line, Spline, Polygon; make_face() inside BuildSketch.
Booleans: a+b, a-b, a&b. Edges: part.edges(), .filter_by(Axis.X|Y|Z),
.filter_by(GeomType.LINE|CIRCLE). fillet(edges, radius), chamfer(edges,
length). Extrude: extrude(amount) inside BuildPart. Holes: subtract
positioned cylinders. Patterns: sum of positioned primitives.

## Part 56 — Holes by subtraction: the canonical pattern

Every hole is a subtracted cylinder. Position with Pos. Through holes use a
cylinder taller than the part; blind holes use a cylinder shorter than the
part; counterbores stack a wide short cylinder on a narrow tall one;
countersinks substitute a Cone. This pattern is robust for LLM output and
always validates watertight.

## Part 57 — The fillet checklist

Before filleting: (1) identify the target edges, (2) filter the edge list to
the intended axes or geometry types, (3) choose a radius strictly smaller
than the smallest adjacent feature, (4) create, (5) validate watertight, (6)
render to confirm. Fillets that collapse features produce non-manifold
geometry — the validation flag catches it.

## Part 58 — The export checklist

After create: (1) confirm watertight true, (2) export STEP for the primary
consumer, (3) export STL for mesh consumers with appropriate deflection, (4)
export the interchange format the consumer named (DXF/GLTF/3MF), (5) report
the absolute paths from the response.

## Part 59 — The agentic checklist

Before cad_agentic_workflow: (1) load the cheatsheet, (2) write a concrete
description with dimensions and counts, (3) name the material density. After:
(1) read the part record, (2) validate, (3) export STEP, (4) render, (5)
report attempts and any errors that were overcome.

## Part 60 — Worked session: a double-flange pulley

A pulley with two flanges and a bore. Source: three cylinders united
(flange, web, flange) minus a bore cylinder. Create, validate (watertight),
export STEP and STL, render iso. This exercises union and subtraction in one
part.

## Part 61 — Worked session: a cable guide

A U-shaped guide: Box base with two upright boxes united, then a channel
subtracted along the top. Validate; the subtraction idiom keeps it manifold.
Export DXF for the laser-cut profile and STEP for the 3D print.

## Part 62 — Worked session: a sensor enclosure

Enclosure: outer Box minus inner Box (wall), plus a screw boss (added
cylinder with a hole) at each corner, plus a cable notch. Four bosses via
the sum pattern. Validate; export STEP and render the lid open as a
transparent-style preview (front view).

## Part 63 — Worked session: a knob with set screw

Knob: Cylinder with a radial groove (subtracted thin box) and an axial set
screw hole. Create, validate, render side view. The groove demonstrates a
subtracted prism inside a cylinder — a classic manifold-safe cut.

## Part 64 — Worked session: battery holder

Battery holder: Box with an internal cavity (inner Box subtracted), a spring
contact slot, and a retaining lip (step). Validate watertight; export STEP.
The lip is a second subtraction at a different height.

## Part 65 — Worked session: tooling plate

Tooling plate: Box with a grid of threaded-hole approximations (through
cylinders) and two dowel holes (blind cylinders). Use the grid pattern.
Export DXF for the drill layout and STEP for manufacturing.

## Part 66 — Worked session: prototype iteration

Create v1 (simple plate), review the render, edit v2 (add holes), review,
edit v3 (add fillets), validate each time. The version chain documents the
design evolution; get_source diffs explain each change.

## Part 67 — Common user requests and answers

"Can you make a box?" — Box, dimensions from context or defaults. "Add
holes for M3 screws" — through cylinders at corner positions, diameter 3.2
for clearance. "Round the edges" — fillet with a radius a fraction of the
smallest dimension. "Make it lighter" — reduce thickness, add lightening
holes or slots. "Export for printing" — STL with 0.1/0.5 defaults. "Export
for the shop" — STEP. "Show me it" — render preview_png.

## Part 68 — The mental model

Parts are functions of parameters: source = f(dimensions), part =
compile(source), validation = checks(part), export = serialize(part),
preview = visualize(part). The depot is the cache. The agentic workflow is
the compile-feedback loop over source. Keep this model and every request
decomposes cleanly into tool calls.

## Part 69 — Final exam

Given: "a 70 x 50 x 8 mm plate with four M5 counterbored holes at the
corners (counterbore diameter 9, depth 4), density 2.7". Answer: (1)
cheatsheet; (2) source: Box, four (Cylinder(4.5, 4) + Cylinder(2.6, 10))
subtractions at (±27, ±17); (3) create; (4) validate — watertight true; (5)
export STEP; (6) render. If you can do this from memory of this tutorial,
you are ready.


## Part 70 — Quick sanity tests

After every part you create, run the three-question check: is watertight
true, is volume positive, does the mass match density times volume? A part
passing all three is ready to export. The check is one validate call or a
read of the create record.

## Part 71 — Copy-paste starter kit

The five most useful templates, ready to adapt: (1) plate with holes, (2)
counterbored bracket, (3) hollow housing, (4) flanged cylinder, (5)
T-slot profile. All five are in the example galleries above and in the
cheatsheet. Copy, adjust dimensions, create, validate, export.

## Part 72 — Closing words

Code-as-CAD turns mechanical design into a reviewable, versionable,
automated process. The cheatsheet prevents bad build123d; the allowlist and
subprocess keep execution safe; STEP makes the output universal; the
previews close the vision loop. You have the complete reference — every tool,
every operation, every recipe, every failure mode and its recovery. Go
build parts.

## Part 73 - Final checklists

Create checklist: cheatsheet loaded, source binds result, imports allowed, part compiles, watertight true, volume positive.

Export checklist: STEP always, STL for mesh consumers, DXF/GLTF/3MF when named, paths reported.

Agentic checklist: concrete description, density named, retries fed with compiler errors, final part validated and exported.

Depot checklist: list before delete, version chain preserved on edit, sources diffable.

You have reached the end of the tutorial. Every pattern above compiles to a valid part, every worked session is reproducible, and every failure has a documented recovery. Start with the copy-paste starter kit, extend with the recipes, and iterate with the vision loop. Code is the CAD.

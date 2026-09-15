# build123d Patterns — the LLM cheatsheet

This file is the reference for writing codecad-mcp part sources. Read it
before generating any build123d code. All dimensions are **millimetres**.

**About the library:** [build123d](https://github.com/gumyr/build123d) 0.11.1
(Apache-2.0, by Roger Maitland) is a Python CAD library on the OpenCascade (OCCT
7.9.3) kernel - the successor to CadQuery. It is procedural, not parametric:
there is no feature tree to edit later, so changing a dimension means editing
code. Fillets and chamfers can fail on tight geometry, and STEP import is static.
The webapp's **Help -> build123d** tab has the full provenance, usage, limits, and
community links.

## The contract

Every part source executed by `cad_part.create` MUST:

1. Import from `build123d` (the runner preloads `build123d`, `math`, `numpy`).
2. Bind the final object to the name **`result`** (a `Part`, `Compound`, or `Sketch`).
3. Complete within 60 seconds.

```python
from build123d import *
result = Box(40, 20, 5)          # 40 x 20 x 5 mm box
```

## Primitives

| Call | Shape |
|------|-------|
| `Box(w, d, h)` | axis-aligned box |
| `Cylinder(r, h)` | cylinder along Z |
| `Cone(r1, r2, h)` | frustum (r2=0 -> cone) |
| `Sphere(r)` | sphere |
| `Torus(major_r, minor_r)` | torus |
| `Polygon(r, n)` | regular polygon sketch |
| `Line((x1,y1),(x2,y2))` / `Spline(...)` / `Circle(r)` | sketch primitives |

## Positions and workplanes

```python
from build123d import *
result = Pos(10, 20, 0) * Box(5, 5, 5)          # translate
result = Rot(45, 0, 0) * Box(5, 5, 5)           # rotate
result = Pos(0, 0, 10) * Rot(90, 0, 0) * Cylinder(2, 10)   # combine
```

Workplane modelling (sketch on a plane, extrude):

```python
from build123d import *
with BuildPart() as bp:
    with BuildSketch() as sk:
        Rectangle(30, 20)
    extrude(amount=10)
result = bp.part
```

## Holes

Drill holes by subtracting cylinders (the reliable pattern for LLM output):

```python
from build123d import *
b = Box(40, 20, 5)
hole = Cylinder(4, 10)                 # r=4, taller than the part
result = b - Pos(10, 0, 0) * hole - Pos(-10, 0, 0) * hole
```

Counterbore (large shallow cylinder + through hole):

```python
from build123d import *
b = Box(40, 20, 5)
cb = Cylinder(8, 2.5)                  # counterbore
th = Cylinder(3, 10)                   # through hole
result = b - Pos(0, 0, 2.5) * cb - Pos(0, 0, 0) * th
```

## Fillets and chamfers

```python
from build123d import *
b = Box(10, 10, 10)
result = fillet(b.edges(), radius=2)         # ALL edges
# selective: pass the edge list: b.edges().filter_by(Axis.Z) etc.
result2 = chamfer(Box(10, 10, 10).edges(), length=1)
```

`fillet` needs edges: `part.edges()` returns all; filter with
`.filter_by(Axis.X)` / `filter_by(GeomType.LINE)` when only some edges.

## Boolean operations

```python
from build123d import *
a = Box(10, 10, 10)
b = Pos(5, 0, 0) * Box(10, 10, 10)
result = a + b          # union
result = a - b          # subtract
result = a & b          # intersect
```

## Patterns

```python
from build123d import *
from math import radians
b = Box(40, 40, 4)
hole = Cylinder(2, 10)
holes = sum(Pos(x, y, 0) * hole for x in (-15, 15) for y in (-15, 15))
result = b - holes
```

Linear/polar location helpers:

```python
from build123d import *
with BuildPart() as bp:
    Box(40, 40, 4)
    with Locations(*[(x, y) for x in (-10, 10) for y in (-10, 10)]):
        Cylinder(2, 10, mode=Mode.SUBTRACT)
result = bp.part
```

## Extruded profiles (2D -> 3D)

```python
from build123d import *
with BuildPart() as bp:
    with BuildSketch() as sk:
        with BuildLine() as ln:
            l1 = Line((0, 0), (30, 0))
            l2 = Line((30, 0), (30, 10))
            l3 = Line((30, 10), (0, 10))
            l4 = Line((0, 10), (0, 0))
        make_face()
    extrude(amount=5)
result = bp.part
```

## T-slot profile (the classic)

```python
from build123d import *
w, h, slot = 20, 20, 6
with BuildPart() as bp:
    with BuildSketch() as sk:
        Rectangle(w, h)
    extrude(amount=20)
    with Locations([Pos(0, 0, 0)]):
        pass
# simpler: cut a slot by subtraction
result = Box(w, h, 20) - Pos(0, 0, 10) * Box(slot, 3, 20) - Pos(0, 0, 10) * Box(2*slot, 1.5, 20)
```

## Gotchas

- `result` must be the LAST assignment; the runner reads it after exec.
- Units are millimetres everywhere; density defaults to 1.0 g/cm3.
- Boolean/pattern expressions can be slow with many operations - keep parts
  under ~200 primitives for the 60s budget.
- `fillet`/`chamfer` operate on edge lists; pass `part.edges()` explicitly.
- For thin-walled parts prefer subtraction over shells (simpler, robust).
- When the part must be a single solid (3D printing), prefer `BuildPart` and
  boolean subtraction over sketch-face extrusion where possible.
- STL export uses tolerance 0.1 mm / 0.5 degrees by default; lower for fine
  curves, higher for speed.

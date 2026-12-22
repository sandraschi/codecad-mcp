"""Regression test: DXF polyline arcs must import bulging the right way.

build123d 0.11.1 `import_dxf` passed the vertex bulge to `SagittaArc` with the
wrong sign (upstream build123d#1368), so every polyline arc came in bulging
inward. EasyEDA board outlines (exported by boardcraft's `easyeda-format` as R12
POLYLINE with bulges) then produced enclosures with dented corners. Fixed by
build123d 0.15.0.

The DXF is built here with ezdxf (a build123d dependency): a 25.4 mm square
whose right side is a semicircle (bulge 1.0 on the 25.4,0 vertex).
"""

import math

import ezdxf
from build123d import Face, import_dxf

SIDE = 25.4
RADIUS = SIDE / 2
# Square plus the outward half-disc; the 0.11.1 bug gave square minus it (391.81).
EXPECTED_AREA = SIDE * SIDE + math.pi * RADIUS**2 / 2  # 898.51 mm2


def test_polyline_bulge_arc_imports_outward(tmp_path):
    doc = ezdxf.new("R12")
    doc.modelspace().add_polyline2d(
        [(0, 0, 0, 0, 0), (SIDE, 0, 0, 0, 1.0), (SIDE, SIDE, 0, 0, 0), (0, SIDE, 0, 0, 0)],
        format="xyseb",
        close=True,
    )
    path = tmp_path / "bulge_square.dxf"
    doc.saveas(path)

    wires = import_dxf(str(path)).wires()  # import_dxf returns the outline, not a face
    assert len(wires) == 1
    face = Face(wires[0])

    assert math.isclose(face.area, EXPECTED_AREA, abs_tol=0.05), face.area
    bbox = face.bounding_box()
    assert math.isclose(bbox.max.X, SIDE + RADIUS, abs_tol=1e-3), bbox.max.X  # 38.1
    assert math.isclose(bbox.min.X, 0.0, abs_tol=1e-3)
    assert math.isclose(bbox.min.Y, 0.0, abs_tol=1e-3)
    assert math.isclose(bbox.max.Y, SIDE, abs_tol=1e-3)

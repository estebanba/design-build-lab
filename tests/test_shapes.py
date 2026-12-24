"""The furniture model's shapes: where profiles, cylinders and holes land, and the clash check on them."""

import uuid

import numpy as np
import ifcopenshell
import ifcopenshell.geom
import pytest

from lab.furniture.ifc import FurnitureModel, ShapeRecorder

L = [(0, 0), (200, 0), (200, 10), (20, 10), (10, 20), (10, 135), (0, 135)]   # a bracket's side, (y, z)


@pytest.fixture(scope="module")
def written(tmp_path_factory):
    m = FurnitureModel("test", uuid.uuid4())
    m.material("s", "steel", "steel", (0.2, 0.2, 0.2))
    items = {
        "yz": m.profile("yz", L, 1000, 30),
        "xz": m.profile("xz", [(0, 0), (300, 0), (300, 50), (0, 20)], 100, 40),
        "xy": m.profile("xy", [(0, 0), (100, 0), (100, 60), (0, 60)], 500, 19),
        "cx": m.cylinder("x", (0, 50, 50), 20, 300),
        "cy": m.cylinder("y", (40, 0, 60), 10, 120),
        "cz": m.cylinder("z", (70, 80, 0), 35, 13),
        "holed": m.subtract(m.profile("yz", L, 2000, 30), [m.cylinder("y", (2015, -1, 95), 10.5, 12)]),
    }
    for k, it in items.items():
        m.element("IfcDiscreteAccessory", k, k, [it], "s")
    path = tmp_path_factory.mktemp("ifc") / "shapes.ifc"
    m.write(path)
    return m, ifcopenshell.open(str(path))


def test_shapes_land_where_recorded(written):
    """Each shape, triangulated by IfcOpenShell, fills the box recorded for the drawings and the workbench
    (the IFC has y mirrored: the project's frame is left-handed)."""
    m, f = written
    rec = {e["key"]: e["shapes"][0] for e in m.elements}
    s = ifcopenshell.geom.settings()
    s.set("use-world-coords", True)
    for el in f.by_type("IfcDiscreteAccessory"):
        v = np.array(ifcopenshell.geom.create_shape(s, el).geometry.verts).reshape(-1, 3) * 1000
        v[:, 1] *= -1
        lo, hi = np.array(rec[el.Name]["min"]), np.array(rec[el.Name]["min"]) + np.array(rec[el.Name]["size"])
        assert np.allclose(v.min(axis=0), lo, atol=0.6), el.Name
        assert np.allclose(v.max(axis=0), hi, atol=0.6), el.Name


def test_a_hole_is_an_opening_and_is_cut(written):
    """A hole is an IfcOpeningElement voiding the part (as a door voids a wall), and the triangulation has it."""
    _, f = written
    holed = next(e for e in f.by_type("IfcDiscreteAccessory") if e.Name == "holed")
    plain = next(e for e in f.by_type("IfcDiscreteAccessory") if e.Name == "yz")
    assert [r.RelatedOpeningElement.is_a() for r in holed.HasOpenings] == ["IfcOpeningElement"]
    s = ifcopenshell.geom.settings()
    tri = lambda e: len(ifcopenshell.geom.create_shape(s, e).geometry.faces) // 3  # noqa: E731
    assert tri(holed) > tri(plain) + 20


def test_stamped_ids_are_stable_and_unique():
    """Two identical builds get the same GlobalIds; ids made from keys are kept."""
    import ifcopenshell.api as api
    import ifcopenshell.api.root  # noqa: F401
    from lab.ifc import stamp_guids

    ns = uuid.UUID("00000000-0000-0000-0000-000000000001")

    def build():
        f = ifcopenshell.file(schema="IFC4")
        for name in ("Wall", "Wall", "Slab"):
            api.root.create_entity(f, ifc_class="IfcWall" if name == "Wall" else "IfcSlab", name=name)
        kept = api.root.create_entity(f, ifc_class="IfcDoor", name="Door")
        kept.GlobalId = "0123456789012345678901"
        stamp_guids(f, ns, keep=lambda e: e.is_a("IfcDoor"))
        return [e.GlobalId for e in f.by_type("IfcRoot")]

    a, b = build(), build()
    assert a == b and len(set(a)) == len(a) and "0123456789012345678901" in a


def test_ifc5d_quantities_for_a_wall():
    """Quantities come from ifc5d (IfcOpenShell's take-off): a wall along its own x axis, 4 m long."""
    import ifcopenshell.api as api
    import ifcopenshell.util.element as ue
    import ifc5d.qto
    for mod in ("root", "unit", "context", "geometry", "project"):
        __import__(f"ifcopenshell.api.{mod}")
    f = api.project.create_file(version="IFC4")
    api.root.create_entity(f, ifc_class="IfcProject")
    api.unit.assign_unit(f, length={"is_metric": True, "raw": "METERS"})
    body = api.context.add_context(f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW",
                                   parent=api.context.add_context(f, context_type="Model"))
    w = api.root.create_entity(f, ifc_class="IfcWall", name="W")
    api.geometry.edit_object_placement(f, product=w)
    api.geometry.assign_representation(f, product=w, representation=api.geometry.add_wall_representation(
        f, context=body, length=4.0, height=3.0, thickness=0.2))
    ifc5d.qto.edit_qtos(f, ifc5d.qto.quantify(f, {w}, ifc5d.qto.rules["IFC4QtoBaseQuantities"]))
    q = ue.get_psets(w, qtos_only=True)["Qto_WallBaseQuantities"]
    assert (round(q["Length"], 3), round(q["Width"], 3), round(q["Height"], 3), round(q["NetVolume"], 3)) == (4.0, 0.2, 3.0, 2.4)

def test_a_pipe_through_a_wall_is_a_penetration_and_one_along_it_is_embedded():
    import ifcopenshell.api as api
    for mod in ("root", "unit", "context", "geometry", "project"):
        __import__(f"ifcopenshell.api.{mod}")
    from lab.ifc import add_penetrations, penetrations
    f = api.project.create_file(version="IFC4")
    api.root.create_entity(f, ifc_class="IfcProject")
    api.unit.assign_unit(f, length={"is_metric": True, "raw": "METERS"})
    body = api.context.add_context(f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW",
                                   parent=api.context.add_context(f, context_type="Model"))
    w = api.root.create_entity(f, ifc_class="IfcWall", name="W")              # x 0..4, y 0..0.3, z 0..3
    api.geometry.edit_object_placement(f, product=w)
    api.geometry.assign_representation(f, product=w, representation=api.geometry.add_wall_representation(
        f, context=body, length=4.0, height=3.0, thickness=0.3))

    def pipe(name, a, b):
        p = api.root.create_entity(f, ifc_class="IfcPipeSegment", name=name)
        api.geometry.edit_object_placement(f, product=p)
        line = f.createIfcPolyline([f.createIfcCartesianPoint(a), f.createIfcCartesianPoint(b)])
        api.geometry.assign_representation(f, product=p, representation=f.createIfcShapeRepresentation(
            body, "Body", "AdvancedSweptSolid", [f.createIfcSweptDiskSolid(line, 0.02, None, None, None)]))

    pipe("across", (1.0, -1.0, 1.0), (1.0, 1.0, 1.0))
    pipe("along", (0.5, 0.15, 2.0), (3.5, 0.15, 2.0))
    found = {p["service"].Name: p for p in penetrations(f)}
    assert found["across"]["kind"] == "penetration" and found["along"]["kind"] == "embedded"
    assert abs(float(((found["across"]["end"] - found["across"]["start"]) ** 2).sum() ** 0.5) - 0.3) < 1e-6
    assert add_penetrations(f) == 1 and len(w.HasOpenings) == 1


def test_ifcclash_finds_a_bracket_bend_in_a_shelf(tmp_path):
    """The kitchen niche's fit check uses IfcClash: without the shelf's chamfer, every bracket's bend runs into
    its shelf, and IfcClash says so; with it, nothing clashes."""
    import importlib.util
    import sys
    from pathlib import Path

    here = Path(__file__).resolve().parents[1] / "projects" / "kitchen-niche"
    sys.path.insert(0, str(here))
    spec = importlib.util.spec_from_file_location("niche_build_clash", here / "seed" / "build.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    d = m.DECIDED
    panels, frame, *_ = m.base_design(d)
    m.build_ifc(d, *m.design(d), tmp_path / "ok.ifc", base=panels, frame=frame)
    assert m.clashes(tmp_path / "ok.ifc") == []
    m.shelf_chamfer = lambda d: 0.0
    m.build_ifc(d, *m.design(d), tmp_path / "bad.ifc", base=panels, frame=frame)
    found = m.clashes(tmp_path / "bad.ifc")
    assert len(found) >= 6 and all({c["a_name"].split()[0], c["b_name"].split()[0]} == {"Bracket", "Shelf"} for c in found)

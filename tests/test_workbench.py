"""The workbench bridge: drag handles measured from a build's shapes, and drawings cut from a model."""

import uuid

import ifcopenshell
import pytest

from lab.furniture.ifc import FurnitureModel, ShapeRecorder
from lab.workbench import handles, stat, table
from lab.workbench.cut import View, draw, meshes

PARAMS = [{"key": "h", "label": "Height", "default": 400, "min": 100, "max": 900},
          {"key": "w", "label": "Width", "default": 600, "min": 300, "max": 1200}]


def populate(m, v):
    m.element("IfcPlate", "Shelf", "shelf", [m.box((0, 0, v["h"]), (v["w"], 300, 19))], "board")
    m.element("IfcPlate", "Side", "side", [m.box((v["w"], 0, 0), (19, 300, v["h"] + 19))], "board")


def boxes_of(v):
    r = ShapeRecorder()
    populate(r, v)
    return r.shapes


def test_handles_measure_moves_and_stretches():
    hs = handles(boxes_of, {"h": 400, "w": 600}, {"h": ["shelf"], "w": ["side"]}, {"shelf": "S", "side": "D"}, PARAMS)
    by = {h["param"]: h for h in hs}
    assert by["h"]["grips"] == ["S"]
    eff = {(e["id"], e["axis"]): (e["lo"], e["hi"]) for e in by["h"]["effects"]}
    assert eff[("S", "z")] == (1, 1)                    # the shelf moves up
    assert eff[("D", "z")] == (0, 1)                    # the side stretches
    eff = {(e["id"], e["axis"]): (e["lo"], e["hi"]) for e in by["w"]["effects"]}
    assert eff[("D", "x")] == (1, 1) and eff[("S", "x")] == (0, 1)


def test_handles_step_down_at_the_top_of_the_range():
    hs = handles(boxes_of, {"h": 900, "w": 600}, {"h": ["shelf"]}, {"shelf": "S", "side": "D"}, PARAMS)
    assert hs and all(e["lo"] in (0, 1) for e in hs[0]["effects"])


def test_stat_and_table_carry_numbers_and_the_link_column():
    s = stat("Cost", 1384, "EUR", approx=True, help="cost")
    assert s["value"] == "about 1384 EUR" and s["number"] == 1384 and s["approx"] is True
    assert stat("Checks", text="all pass", ok=True) == {"label": "Checks", "value": "all pass", "ok": True}
    assert table("t", "T", ["A", "Where"], [], link_col="Where")["link_col"] == 1


@pytest.fixture(scope="module")
def model(tmp_path_factory):
    m = FurnitureModel("test", uuid.uuid4())
    m.material("board", "board", "wood", (0.8, 0.7, 0.5))
    populate(m, {"h": 400, "w": 600})
    path = tmp_path_factory.mktemp("ifc") / "m.ifc"
    m.write(path)
    return m, ifcopenshell.open(str(path))


def test_a_section_cuts_and_an_elevation_does_not(model):
    m, f = model
    ms = meshes(f)
    guid = {e["key"]: e["guid"] for e in m.elements}
    elev = draw(ms, View("e", "Elevation", (1, 0, 0), (0, 0, 1)))
    assert 'class="el cut' not in elev and f'data-id="{guid["shelf"]}"' in elev
    # a section at x = 0.3 m looking along +x cuts the shelf; the side, at x = 0.6, is seen beyond
    sec = draw(ms, View("s", "Section", (0, -1, 0), (0, 0, 1), cut=0.3))
    assert sec.count('class="el cut') == 1 and f'data-id="{guid["shelf"]}" class="el cut' in sec
    assert f'data-id="{guid["side"]}" class="el beyond' in sec     # seen beyond the plane


def test_dimensions_are_drawn_in_mm(model):
    _, f = model
    svg = draw(meshes(f), View("e", "E", (1, 0, 0), (0, 0, 1), dims=[((0, 0, 0), (0.6, 0, 0), -0.1)]))
    assert '>600</text>' in svg


def _door_file(op, plan_curve=None):
    """A 0.9 m door in a wall along y, its placement turned so its local x runs along world +y."""
    import numpy as np
    import ifcopenshell.api as api
    for mod in ("root", "unit", "context", "geometry", "spatial", "project", "aggregate"):
        __import__(f"ifcopenshell.api.{mod}")
    f = api.project.create_file(version="IFC4")
    p = api.root.create_entity(f, ifc_class="IfcProject")
    api.unit.assign_unit(f, length={"is_metric": True, "raw": "METERS"})
    ctx = api.context.add_context(f, context_type="Model")
    body = api.context.add_context(f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=ctx)
    st = api.root.create_entity(f, ifc_class="IfcBuildingStorey", name="Ground")
    st.Elevation = 0.0
    api.aggregate.assign_object(f, products=[st], relating_object=p)
    d = api.root.create_entity(f, ifc_class="IfcDoor", name="Door")
    d.OperationType = op
    M = np.eye(4)
    M[:3, 0], M[:3, 1], M[:3, 3] = (0, 1, 0), (-1, 0, 0), (5, 2, 0)
    api.geometry.edit_object_placement(f, product=d, matrix=M)
    rep = api.geometry.add_wall_representation(f, context=body, length=0.9, height=2.0, thickness=0.1)
    api.geometry.assign_representation(f, product=d, representation=rep)
    api.spatial.assign_container(f, products=[d], relating_structure=st)
    if plan_curve:
        pl = api.context.add_context(f, context_type="Plan")
        line = f.createIfcPolyline([f.createIfcCartesianPoint(q) for q in plan_curve])
        api.geometry.assign_representation(f, product=d, representation=f.createIfcShapeRepresentation(pl, "Plan", "Curve2D", [line]))
    return f


def test_door_swing_follows_the_ifc_convention():
    """SINGLE_SWING_LEFT: opens towards local +y, hinge at local x = 0. With local x along world +y and local y
    along world -x, the hinge is at (5, 2) and the open leaf points to world -x."""
    import numpy as np
    from lab.workbench.cut import door_swings
    f = _door_file("SINGLE_SWING_LEFT")
    (gid, lines), = door_swings(f, meshes(f), 1.2)
    leaf = lines[1]
    assert np.allclose(leaf[0][:2], [5 - 0.1, 2], atol=0.01)        # the hinge, on the +y face of the 0.1 wall body
    assert np.allclose(leaf[1][:2], [5 - 0.1 - 0.9, 2], atol=0.01)  # the open leaf, 0.9 long, towards world -x
    assert door_swings(_door_file("DOUBLE_DOOR_SLIDING"), meshes(_door_file("DOUBLE_DOOR_SLIDING")), 1.2) == []


def test_a_door_s_own_plan_symbol_wins():
    import numpy as np
    from lab.workbench.cut import door_swings
    f = _door_file("SINGLE_SWING_RIGHT", plan_curve=[(0.0, 0.0), (0.0, 0.9)])
    (gid, lines), = door_swings(f, meshes(f), 1.2)
    assert len(lines) == 1 and np.allclose(lines[0][1][:2], [5 - 0.9, 2], atol=0.01)


def test_outside_model_folders_come_only_from_the_list(tmp_path, monkeypatch):
    import json
    import lab.workbench.__main__ as wb
    good = tmp_path / "models"
    good.mkdir()
    (good / "a.ifc").write_text("")
    lst = tmp_path / "external.json"
    lst.write_text(json.dumps({"clinic": {"title": "Clinic", "models": str(good)},
                               "kitchen-niche": {"models": str(good)},          # a real project's name: refused
                               "Bad Id": {"models": str(good)},
                               "gone": {"models": str(tmp_path / "missing")}}))
    monkeypatch.setattr(wb, "EXTERNAL", lst)
    assert list(wb.external()) == ["clinic"]
    assert wb.models_dir("clinic") == good.resolve()
    clinic = [p for p in wb.list_projects() if p["id"] == "clinic"][0]
    assert clinic["external"] and clinic["models"] == [{"file": "a.ifc", "bytes": 0}] and not clinic["parametric"]
    monkeypatch.setattr(wb, "EXTERNAL", tmp_path / "none.json")
    assert wb.external() == {}


def test_changes_in_an_ifc_come_back_as_inputs(tmp_path):
    """The kitchen niche built at other values stands for a copy edited in Bonsai: the sync finds those values,
    and a part moved by hand, which no input expresses, is listed."""
    import importlib.util
    import sys
    from pathlib import Path

    import ifcopenshell
    import ifcopenshell.api.geometry
    import ifcopenshell.util.placement as up
    from lab.workbench.sync import from_ifc

    here = Path(__file__).resolve().parents[1] / "projects" / "kitchen-niche"
    sys.path.insert(0, str(here))
    spec = importlib.util.spec_from_file_location("niche_build", here / "build.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    base = {p["key"]: p["default"] for p in m.WORKBENCH["params"]}
    m.workbench({**base, "s2": 1720, "tower_w": 520}, tmp_path)
    f = ifcopenshell.open(str(tmp_path / "kitchen-niche.ifc"))
    b = next(e for e in f.by_type("IfcDiscreteAccessory") if e.Name == "Bracket S3.2")
    M = up.get_local_placement(b.ObjectPlacement)
    M[0, 3] += 0.04
    ifcopenshell.api.geometry.edit_object_placement(f, product=b, matrix=M, is_si=True)
    f.write(str(tmp_path / "edited.ifc"))
    r = from_ifc(m, base, tmp_path / "edited.ifc")
    assert {c["key"]: c["to"] for c in r["changes"]} == {"s2": 1720, "tower_w": 520}
    assert [u["name"] for u in r["unmapped"]] == ["Bracket S3.2"]
    assert from_ifc(m, base, tmp_path / "kitchen-niche.ifc")["unmapped"] == []

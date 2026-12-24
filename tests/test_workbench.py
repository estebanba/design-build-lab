"""The workbench bridge: drag handles measured from a build's shapes, outside model folders, the Bonsai round trip."""

from lab.furniture.ifc import ShapeRecorder
from lab.workbench import handles, stat, table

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
    spec = importlib.util.spec_from_file_location("niche_build", here / "seed" / "build.py")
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

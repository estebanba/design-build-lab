"""The kitchen niche's analysis reads its model (the design, tracked in git) and finds what the seed designed."""

import importlib.util
from pathlib import Path

NICHE = Path(__file__).resolve().parents[1] / "projects" / "kitchen-niche"


def _analyse():
    spec = importlib.util.spec_from_file_location("niche_analyse", NICHE / "analyse.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def test_the_analysis_reads_the_model():
    m = _analyse()
    r = m.analyse(NICHE / "models" / "kitchen-niche.ifc")
    summary = {s["label"]: s.get("text") or s.get("value") for s in r["summary"]}
    assert summary["Checks"] == "all pass"
    assert str(summary["Board sheets"]) == "4"
    assert summary["Shelf front drop"] == "1.41 of 1.5 mm"
    sag = next(t for t in r["checks"] if t["id"] == "shelf-checks")
    assert [row["cells"][1] for row in sag["rows"]] == [6] * 6          # six brackets under each shelf, both loads
    brackets = next(t for t in r["checks"] if t["id"] == "bracket-checks")
    assert {(row["cells"][1], row["cells"][2]) for row in brackets["rows"]} == {(12.0, 95.0)}   # wall gap, anchor
    cut = next(t for t in r["tables"] if t["id"] == "shelves-cutlist")
    assert cut["rows"][0]["cells"][1:5] == ["Shelf", 3, 2205, 238]

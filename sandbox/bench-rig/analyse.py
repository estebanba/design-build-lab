"""The bench proof of concept's analysis: read the IFC Bonsai saved and work out the cut list, the board and
whether a person can stand on each lid. Nothing here makes geometry: the design lives in Blender (drivers on a
controller, Bonsai arrays), and this only reads what came out.

    uv run python sandbox/bench-rig/analyse.py            # prints the tables
The workbench calls `analyse(path)` for the model (local/workbench-external.json names this file).
"""

from __future__ import annotations

from collections import defaultdict
from pathlib import Path

import ifcopenshell
import ifcopenshell.util.placement as up
import ifcopenshell.util.unit as un

from lab.furniture import Part
from lab.furniture import catalog_de as cat
from lab.furniture.checks import panel_point_load
from lab.furniture.nesting import nest

BOARD = cat.DREISCHICHT_FICHTE_19
PERSON = 100.0               # kg on a lid, mid-span (as the kitchen niche's lid check)
HERE = Path(__file__).resolve().parent


def boards(f) -> list[dict]:
    """Each plate: name, GlobalId, size (profile x, profile y, extrusion, mm) and where its box lies in x."""
    s = un.calculate_unit_scale(f) * 1000                 # model units -> mm
    out = []
    for p in f.by_type("IfcPlate"):
        body = [i for r in p.Representation.Representations if r.RepresentationIdentifier == "Body" for i in r.Items]
        solid = next((i for i in body if i.is_a("IfcExtrudedAreaSolid") and i.SweptArea.is_a("IfcRectangleProfileDef")), None)
        if solid is None:
            continue
        x, y, z = solid.SweptArea.XDim * s, solid.SweptArea.YDim * s, solid.Depth * s
        M = up.get_local_placement(p.ObjectPlacement)
        x0 = M[0, 3] * s
        out.append({"name": p.Name or "Plate", "guid": p.GlobalId, "size": (x, y, z), "x": (x0, x0 + x), "z": M[2, 3] * s})
    return out


def analyse(path) -> dict:
    from lab.workbench import row, stat, table

    f = ifcopenshell.open(str(path))
    bs = boards(f)
    # the cut list: identical boards together; the length runs along the longer side (the grain)
    groups: dict[tuple, list[dict]] = defaultdict(list)
    for b in bs:
        t = min(b["size"])
        a, w = sorted((d for d in b["size"] if d != t or list(b["size"]).count(t) > 1), reverse=True)[:2]
        groups[(b["name"], round(a, 1), round(w, 1), round(t, 1))].append(b)
    parts, rows = [], []
    for i, ((name, a, w, t), bb) in enumerate(sorted(groups.items()), 1):
        ref = f"B{i}"
        parts.append(Part(ref, name, len(bb), a, w, BOARD))
        rows.append(row([ref, name, len(bb), a, w, t, "ok" if abs(t - BOARD.thickness) < 0.5 else f"not {BOARD.thickness:g}"],
                        [b["guid"] for b in bb]))
    cut = table("cutlist", "Cut list (read from the IFC)", ["Ref", "Part", "Qty", "Length", "Width", "Thick", "Board"], rows)
    cut["units"] = ["", "", "", "mm", "mm", "mm", ""]
    layout = nest(parts)

    # each lid: the supports under it (ends and partitions overlapping it), the widest clear span between them
    supports = [b for b in bs if b["name"].lower().startswith(("end", "partition"))]
    lid_rows, all_ok = [], True
    for lid in sorted((b for b in bs if b["name"].lower().startswith("lid")), key=lambda b: b["x"][0]):
        l0, l1 = lid["x"]
        under = sorted(((max(s["x"][0], l0), min(s["x"][1], l1)) for s in supports if s["x"][1] > l0 and s["x"][0] < l1))
        edges_held = bool(under) and under[0][0] <= l0 + 25 and under[-1][1] >= l1 - 25
        centres = [(a + b) / 2 for a, b in under]
        span = max((b - a for a, b in zip(centres, centres[1:])), default=l1 - l0)
        depth = sorted(lid["size"])[1]                      # across the span: the lid's other side
        r = panel_point_load(BOARD, span, depth, PERSON * 9.81)
        ok = r.ok and edges_held
        all_ok &= ok
        lid_rows.append(row([f"Lid at x {l0:.0f}", len(under), round(span), r.deflection_mm, r.deflection_limit_mm,
                             r.stress_design, r.stress_limit, "yes" if edges_held else "no: an edge hangs free", ok],
                            [lid["guid"]], ok=ok))
    lids = table("lid-checks", f"Lids: {PERSON:g} kg mid-span, on the ends and partitions under them",
                 ["Lid", "Supports", "Span", "Bend", "Limit", "Stress", "Limit", "Both edges held", "OK"], lid_rows)
    lids["units"] = ["", "", "mm", "mm", "mm", "N/mm2", "N/mm2", "", ""]
    sheets = len(layout.sheets)
    return {
        "tables": [cut],
        "checks": [lids],
        "summary": [stat("Lids", text="all hold" if all_ok else "a lid fails", ok=all_ok),
                    stat("Boards", len(bs)), stat("Board sheets", sheets),
                    stat("Waste", round(layout.waste * 100), "%")],
    }


if __name__ == "__main__":
    r = analyse(HERE / "models" / "bench-rig.ifc")
    for s in r["summary"]:
        print(f"{s['label']}: {s['value']}")
    for t in r["tables"] + r["checks"]:
        print("\n" + t["title"])
        print(" | ".join(t["columns"]))
        for rr in t["rows"]:
            print(" | ".join(str(c) for c in rr["cells"]))

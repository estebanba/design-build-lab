"""The kitchen niche's analysis: read the model (`models/kitchen-niche.ifc`, edited in Bonsai) and work out what
to buy and whether it holds. Nothing here makes geometry: the design is the IFC (decisions A6, B1, revised
2026-12-24); `seed/build.py` only made its first version.

From the model, as it is:
- the cut list: every board's size from its own shape (IfcPlate, the shelves), the battens' lengths (IfcMember);
- nesting on the 2500 x 1250 sheet, the shelves apart from the bench and corner (they are bought apart);
- the shopping list: each part's product and price (Pset_ManufacturerTypeInformation, Lab_Purchase, as the parts
  carry them), counted from the model, plus what isn't modelled (screws, bumpers, oil, saw cuts) by rule;
- shelf sag: each shelf on the brackets found under it; each bracket with the load it takes, its wall gap and
  its anchor's height measured; the lids: a person mid-span, between the hinge and the rails under it;
- the fit: IfcClash, parts running into each other.

    uv run python projects/kitchen-niche/analyse.py         # prints the summary and the tables
The workbench calls `analyse(path)` for the model shown.
"""

from __future__ import annotations

import math
from collections import defaultdict
from pathlib import Path

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.util.element as ue
import numpy as np

from lab.furniture import Part
from lab.furniture import catalog_de as cat
from lab.furniture.checks import flat_bar_bracket, panel_point_load, shelf_on_brackets
from lab.furniture.nesting import cut_linear, nest
from lab.ifc import clashes

HERE = Path(__file__).resolve().parent
MODEL = HERE / "models" / "kitchen-niche.ifc"
BOARD = cat.DREISCHICHT_FICHTE_19
BAR = cat.FLAT_BAR_30x10                 # the brackets' flat bar (the model checks its width)
LOADS = {"Books": 40.0, "Heavy": 60.0}   # kg per metre of shelf (decided 2026-12-03)
PERSON = 100.0                           # kg on a lid, mid-span
BATTEN_STOCK = 2500.0
OIL_COVERAGE, OIL_COATS = 24.0, 2        # m2 per litre per coat (Osmo data sheet), coats
TOUCH = 3.0                              # mm: a part this close under another carries it


def shapes(f) -> dict[str, dict]:
    """Each element's box: world min and max (mm; x along the wall, z up, y into the room as the seed drew it)
    and its own size (the extents of its shape in its own axes, sorted: thickness first)."""
    s = ifcopenshell.geom.settings()
    s.set("use-world-coords", False)
    out = {}
    it = ifcopenshell.geom.iterator(s, f, include=f.by_type("IfcElement"))
    if it.initialize():
        while True:
            sh = it.get()
            v = np.array(sh.geometry.verts).reshape(-1, 3)
            M = np.array(sh.transformation.matrix).reshape(4, 4).T
            w = (np.c_[v, np.ones(len(v))] @ M.T)[:, :3] * 1000
            w[:, 1] *= -1                                # IFC y runs out of the room; the seed's y runs in
            own = np.sort(np.ptp(v, axis=0) * 1000)
            out[sh.guid] = {"lo": w.min(0), "hi": w.max(0), "own": own}
            if not it.next():
                break
    return out


def parts_of(f, box) -> list[dict]:
    out = []
    for e in f.by_type("IfcElement"):
        if e.GlobalId not in box or e.is_a("IfcFeatureElement") or e.is_a("IfcVirtualElement"):   # holes, cuts
            continue
        ps = ue.get_psets(e)
        out.append({"e": e, "guid": e.GlobalId, "name": e.Name or e.is_a(), "cls": e.is_a(), **box[e.GlobalId],
                    "product": ps.get("Pset_ManufacturerTypeInformation", {}), "buy": ps.get("Lab_Purchase", {})})
    return out


def _ref(name: str) -> str:
    return name.rsplit(" ", 1)[-1] if " " in name else name


def _base(name: str) -> str:
    return name.rsplit(" ", 1)[0] if " " in name else name


def cut_list(boards: list[dict]) -> tuple[list[Part], list[dict]]:
    """Identical boards together (same name without its number, same size); length along the longer side."""
    groups = defaultdict(list)
    for b in boards:
        t, w, a = b["own"]
        groups[(_base(b["name"]), round(a), round(w), round(t))].append(b)
    parts, rows = [], []
    for (name, a, w, t), bb in sorted(groups.items(), key=lambda kv: _ref(kv[1][0]["name"])):
        ref = "/".join(sorted({_ref(b["name"]) for b in bb}))
        parts.append(Part(ref, name, len(bb), a, w, BOARD))
        rows.append({"cells": [ref, name, len(bb), a, w, t, "ok" if abs(t - BOARD.thickness) < 0.5 else f"not {BOARD.thickness:g}"],
                     "ids": [b["guid"] for b in bb]})
    return parts, rows


def shelf_checks(parts: list[dict]):
    """Each shelf on the brackets under it (an L-bracket's arm is its lowest bar: its top carries the shelf); each
    bracket with its load, wall gap and anchor height measured."""
    shelves = sorted((p for p in parts if p["cls"] == "IfcFurniture" and p["name"].startswith("Shelf")), key=lambda p: p["lo"][2])
    brackets = [p for p in parts if p["name"].startswith("Bracket")]
    anchors = [p for p in parts if p["cls"] == "IfcMechanicalFastener" and p["name"].startswith("Anchor")]
    out = []
    for s in shelves:
        z0 = s["lo"][2]
        under = sorted((b for b in brackets if abs(b["lo"][2] + BAR.thickness - z0) <= TOUCH and s["lo"][0] < (b["lo"][0] + b["hi"][0]) / 2 < s["hi"][0]),
                       key=lambda b: b["lo"][0])
        length, depth = s["hi"][0] - s["lo"][0], s["hi"][1] - s["lo"][1]
        xs = [(b["lo"][0] + b["hi"][0]) / 2 - s["lo"][0] for b in under]
        if len(xs) < 2:
            out.append({"shelf": s, "brackets": under, "error": f"{len(xs)} bracket(s) under it"})
            continue
        wall = min(b["lo"][1] for b in under)                      # the upstands' backs, on the wall
        gap, front = s["lo"][1] - wall, s["hi"][1] - wall
        arm = z0 - BAR.thickness                                   # the arm's underside
        mine = [a for a in anchors if any(b["lo"][0] - 1 < (a["lo"][0] + a["hi"][0]) / 2 < b["hi"][0] + 1
                                          and b["lo"][2] < (a["lo"][2] + a["hi"][2]) / 2 < b["hi"][2] for b in under)]
        lever = float(np.median([(a["lo"][2] + a["hi"][2]) / 2 - arm for a in mine])) if mine else None
        width = float(np.median([b["hi"][0] - b["lo"][0] for b in under]))
        cases = {}
        for case, load in LOADS.items():
            r = shelf_on_brackets(BOARD, length, depth, xs, load)
            br = flat_bar_bracket(BAR, max(r.reactions_n), gap + depth / 2, front, lever) if lever else None
            cases[case] = (r, br)
        out.append({"shelf": s, "brackets": under, "anchors": mine, "length": length, "depth": depth, "gap": gap,
                    "lever": lever, "bar_ok": abs(width - BAR.width) < 1, "cases": cases})
    return out


def lid_checks(parts: list[dict]):
    """A person mid-span on each lid: it hangs on its hinge at the back and rests on the parts under it."""
    lids = sorted((p for p in parts if p["cls"] == "IfcPlate" and _base(p["name"]).endswith("lid")), key=lambda p: p["lo"][0])
    hinges = [p for p in parts if p["name"].startswith("Lid hinge")]
    out = []
    for lid in lids:
        x0, x1, z = lid["lo"][0], lid["hi"][0], lid["lo"][2]
        over = lambda p: p["lo"][0] < x1 and p["hi"][0] > x0          # noqa: E731
        # what it rests on, across the span (running along the bench); a rail under a joint, along the span,
        # holds an edge but doesn't shorten the span, so it is left out (on the safe side, as the seed did)
        rests = [p for p in parts if p is not lid and over(p) and abs(p["hi"][2] - z) <= TOUCH
                 and p["lo"][1] < lid["hi"][1] and p["hi"][1] > lid["lo"][1] and not p["name"].startswith(("Lid", "Bracket"))
                 and p["hi"][0] - p["lo"][0] >= p["hi"][1] - p["lo"][1]]
        hinge = [h for h in hinges if over(h)]
        lines = sorted({round((p["lo"][1] + p["hi"][1]) / 2, 1) for p in rests}
                       | ({round(lid["lo"][1], 1)} if hinge else set()))
        span = max((b - a for a, b in zip(lines, lines[1:])), default=lid["hi"][1] - lid["lo"][1])
        width = x1 - x0
        r = panel_point_load(BOARD, span, width, PERSON * 9.81, across_grain=True)
        depth = lid["hi"][1] - lid["lo"][1]
        mass = width * depth * BOARD.thickness * 1e-9 * BOARD.density
        out.append({"lid": lid, "rests": rests, "hinged": bool(hinge), "span": span, "r": r, "mass": mass,
                    "torque": mass * 9.81 * depth / 2 / 1000})
    return out


def shopping(parts, layouts: dict[str, object], battens: list[dict], lids: int) -> list[dict]:
    """(item, buy, product, where, EUR/unit, EUR, price status, note, ids) for one group of parts."""
    lines = []
    by_product = defaultdict(list)
    for p in parts:
        if p["buy"] and p["product"].get("ModelLabel"):
            by_product[p["product"]["ModelLabel"]].append(p)
    for label, ps in sorted(by_product.items()):
        buy, prod = ps[0]["buy"], ps[0]["product"]
        unit = buy.get("Unit", "piece")
        if unit == "sheet":
            continue                                          # from the nesting, below
        if unit.startswith("piece ") and battens:
            bars = cut_linear([(b["name"], b["own"][2]) for b in battens], BATTEN_STOCK)
            qty, note = len(bars), f"{len(battens)} pieces, {sum(b['own'][2] for b in battens) / 1000:.1f} m, cut from {len(bars)} lengths"
        else:
            qty, note = len(ps), f"{len(ps)} in the model"
        item = "Frame battens" if unit.startswith("piece ") and battens else _base(ps[0]["name"])
        lines.append(_line(item, qty, unit, f"{prod.get('Manufacturer', '')}: {label}", buy, note, [p["guid"] for p in ps]))
    boards = [p for p in parts if p["buy"].get("Unit") == "sheet"]
    for name, lay in layouts.items():
        if not lay.sheets:
            continue
        ids = [p["guid"] for p in boards]
        prod = BOARD.product
        lines.insert(0, _line("Sheet", len(lay.sheets), "sheet", f"{prod.brand}: {prod.name}", boards[0]["buy"] if boards else {}, f"waste {lay.waste:.0%}", ids))
        lines.insert(1, _product_line("Cuts", lay.cuts, cat.ZUSCHNITT_CUT, f"{len(lay.sheets)} sheet(s), kerf {lay.kerf:g} mm", ids))
    # not modelled: counted by rule from what is
    n_panels = len(boards)
    n_brackets = sum(1 for p in parts if p["name"].startswith("Bracket"))
    if n_brackets:
        lines.append(_product_line("Screw, bracket to shelf", 2 * n_brackets, cat.SPAX_PAN_4x20, "two per bracket (not modelled)", []))
    joins = n_panels - sum(1 for p in parts if p["cls"] == "IfcFurniture")      # shelves sit on brackets, unscrewed
    if joins > 0 or battens:
        lines.append(_product_line("Screws", 8 * max(joins, 0) + 6 * len(battens), cat.SPAX_SENK_4x50,
                                   "about 8 per panel and 6 per batten (not modelled)", []))
    ledger = [p for p in parts if _base(p["name"]).lower() in ("wall ledger", "back blade") and p["cls"] == "IfcMember"]
    backs = [p for p in boards if _base(p["name"]).lower().endswith(" back")]
    if ledger or backs:
        n = sum(math.ceil(p["own"][2] / 400) + 1 for p in ledger) + 2 * len(backs)
        lines.append(_product_line("Wall fixing", n, cat.FISCHER_DUOXPAND_10x120_T,
                                   "about every 400 through the ledger, 2 per carcass back (not modelled)", [p["guid"] for p in ledger + backs]))
    if lids:
        lines.append(_product_line("Bumpers", 4 * lids, cat.BUMPERS, "4 under each lid (not modelled)", []))
    area = sum(2 * p["own"][1] * p["own"][2] for p in boards) / 1e6
    if area:
        litres = area * OIL_COATS / OIL_COVERAGE
        lines.append(_product_line("Finish", math.ceil(litres / 0.375), cat.OSMO_3032_375,
                                   f"{area:.1f} m2 (both faces) x {OIL_COATS} coats = {litres:.2f} l", [p["guid"] for p in boards]))
    return lines


def _line(item, qty, unit, product, buy, note, ids):
    price = buy.get("PriceEUR")
    return {"cells": [item, f"{qty} × {unit}", product, buy.get("Supplier", ""), price,
                      None if price is None else round(qty * price, 2), buy.get("PriceStatus", ""), note], "ids": ids}


def _product_line(item, qty, prod, note, ids):
    units = -(-qty // prod.pack)
    return {"cells": [item, f"{units} × {prod.unit}", f"{prod.brand}: {prod.name}", prod.supplier, prod.price,
                      None if prod.price is None else round(units * prod.price, 2), prod.price_status, f"{qty} needed; {note}"],
            "ids": ids}


def analyse(path=MODEL) -> dict:
    from lab.workbench import row, stat, table

    f = ifcopenshell.open(str(path))
    ps = parts_of(f, shapes(f))
    is_board = lambda p: p["buy"].get("Unit") == "sheet"                         # noqa: E731
    shelf_side = [p for p in ps if p["name"].startswith(("Shelf", "Bracket", "Anchor"))]
    bench_side = [p for p in ps if p not in shelf_side and p["buy"]]
    battens = [p for p in bench_side if p["cls"] == "IfcMember"]
    header = ["Ref", "Part", "Qty", "Length", "Width", "Thick", "Board"]
    units = ["", "", "", "mm", "mm", "mm", ""]
    tables, sheets, total, money = [], 0, 0.0, {}
    for key, title, group in (("shelves", "Shelves", shelf_side), ("bench", "Bench and corner", bench_side)):
        boards = [p for p in group if is_board(p)]
        cparts, crows = cut_list(boards)
        lay = nest(cparts) if cparts else None
        sheets += len(lay.sheets) if lay else 0
        t = table(f"{key}-cutlist", f"{title}: cut list (from the model)", header, [row(r["cells"], r["ids"]) for r in crows])
        t["units"] = units
        tables.append(t)
        if battens and key == "bench":
            bt = table("bench-frame", "Bench: frame battens (from the model)", ["Ref", "Piece", "Length", "Section"],
                       [row([_ref(b["name"]), _base(b["name"]), round(b["own"][2]), f"{b['own'][0]:.0f} × {b['own'][1]:.0f}"], [b["guid"]])
                        for b in sorted(battens, key=lambda b: _ref(b["name"]))])
            bt["units"] = ["", "", "mm", "mm"]
            tables.append(bt)
        lids = sum(1 for p in group if p["cls"] == "IfcPlate" and _base(p["name"]).endswith("lid"))
        lines = shopping(group, {key: lay} if lay else {}, battens if key == "bench" else [], lids)
        sub = sum(c["cells"][5] or 0 for c in lines)
        money[title] = sub
        total += sub
        st = table(f"{key}-shopping", f"{title}: shopping list ({sub:.0f} EUR)",
                   ["Item", "Buy", "Product", "Where", "EUR/unit", "EUR", "Price", "Note"], [row(c["cells"], c["ids"]) for c in lines])
        st["units"] = ["", "", "", "", "EUR", "EUR", "", ""]
        tables.append(st)

    # checks
    checks, all_ok = [], True
    sc = shelf_checks(ps)
    sag_rows, br_rows, drop = [], [], (0.0, 0.0)
    for s in sc:
        ids = [s["shelf"]["guid"]] + [b["guid"] for b in s["brackets"]]
        if "error" in s:
            sag_rows.append(row([s["shelf"]["name"], s["error"], None, None, None, None, False], ids, ok=False))
            all_ok = False
            continue
        for case, (r, br) in s["cases"].items():
            sag_rows.append(row([f"{s['shelf']['name']}, {case.lower()} {LOADS[case]:g} kg/m", len(s["brackets"]), r.sag_short_mm,
                                 r.sag_long_mm, r.sag_limit_mm, f"{max(r.reactions_n) / 9.81:.1f} kg", r.ok], ids, ok=r.ok))
            all_ok &= r.ok
            if br:
                ok = br.ok and s["bar_ok"]
                br_rows.append(row([f"{s['shelf']['name']}, {case.lower()}", round(s["gap"], 1), round(s["lever"], 1), br.stress_design,
                                    br.stress_limit, br.droop_front_mm, br.anchor_tension_n, br.anchor_shear_n, br.wall_pressure,
                                    ok], [b["guid"] for b in s["brackets"]] + [a["guid"] for a in s["anchors"]], ok=ok))
                all_ok &= ok
                drop = max(drop, (br.droop_front_mm, 1.5))
    t = table("shelf-checks", "Shelf sag, on the brackets under each shelf",
              ["Case", "Brackets", "Sag at loading", "Sag after creep", "Limit", "Max load per bracket", "OK"], sag_rows)
    t["units"] = ["", "", "mm", "mm", "mm", "", ""]
    checks.append(t)
    t = table("bracket-checks", f"Brackets ({BAR.width:g} × {BAR.thickness:g} flat bar), as placed",
              ["Case", "Wall gap", "Anchor above arm", "Steel stress", "Limit", "Droop at front", "Anchor pull", "Anchor shear",
               "Pressure on board", "OK"], br_rows)
    t["units"] = ["", "mm", "mm", "N/mm2", "N/mm2", "mm", "N", "N", "N/mm2", ""]
    checks.append(t)
    lc = lid_checks(ps)
    lid_rows, bend = [], None
    for c in lc:
        r = c["r"]
        ok = r.ok and c["hinged"]
        all_ok &= ok
        lid_rows.append(row([c["lid"]["name"], len(c["rests"]), "yes" if c["hinged"] else "no", round(c["span"]), r.deflection_mm,
                             r.deflection_limit_mm, r.stress_design, r.stress_limit, round(c["mass"], 1), round(c["torque"], 1), ok],
                            [c["lid"]["guid"]] + [p["guid"] for p in c["rests"]], ok=ok))
        bend = max(bend or (0, 0), (r.deflection_mm, r.deflection_limit_mm))
    t = table("lid-checks", f"Bench lids: {PERSON:g} kg mid-span, between the hinge and what it rests on",
              ["Lid", "Rests on", "Hinged", "Span", "Deflection", "Limit", "Stress at 1.5 x load", "Limit", "Weight", "Torque on the stay", "OK"],
              lid_rows)
    t["units"] = ["", "", "", "mm", "mm", "mm", "N/mm2", "N/mm2", "kg", "Nm", ""]
    checks.append(t)
    found = clashes(path)
    all_ok &= not found
    rows = [row(["Parts running into each other (IfcClash)", "none" if not found else f"{len(found)} pairs", "none", not found], [], ok=not found)]
    for c in found[:12]:
        rows.append(row([f"  {c['a_name']} into {c['b_name']}", f"{c['type']}, {c['distance'] * 1000:.1f} mm", "", False],
                        [c["a_global_id"], c["b_global_id"]], ok=False))
    checks.insert(0, table("fit-checks", "Fit", ["Check", "Found", "Needs", "OK"], rows))

    summary = [stat("Checks", text="all pass" if all_ok else "a check fails", ok=all_ok)]
    if drop[1]:
        summary.append(stat("Shelf front drop", text=f"{drop[0]:.2f} of {drop[1]:g} mm", ok=drop[0] <= drop[1]))
    if bend:
        summary.append(stat("Lid bend, person", text=f"{bend[0]:.2f} of {bend[1]:.2f} mm", ok=bend[0] <= bend[1]))
    summary += [stat("Cost", text=f"about {total:.0f} EUR"), stat("Board sheets", sheets)]
    for t in tables + checks:                     # NumPy scalars as plain numbers, for JSON and printing
        for r in t["rows"]:
            r["cells"] = [c.item() if hasattr(c, "item") else c for c in r["cells"]]
    return {"tables": tables, "checks": checks, "summary": summary}


if __name__ == "__main__":
    r = analyse()
    for s in r["summary"]:
        print(f"{s['label']}: {s.get('text') or s.get('value')}")
    for t in r["checks"] + r["tables"]:
        print("\n" + t["title"])
        print(" | ".join(t["columns"]))
        for rr in t["rows"]:
            print(" | ".join("" if c is None else str(c) for c in rr["cells"]))

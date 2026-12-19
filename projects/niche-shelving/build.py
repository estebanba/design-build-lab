"""Niche shelving, from one source: shelves 2-4 and their brackets (pilot; the base comes later).

    uv run python projects/niche-shelving/build.py
    uv run python -m lab.ifc check projects/niche-shelving/models/niche-shelving.ifc

Writes:
    shop/shelves.md            shop sheet: assumptions, cut list, cutting plan, shopping list, checks,
                               positions, steps (generated: edit this script, not the file)
    shop/shelves-cutlist.csv   the cut list
    shop/shelves-cutting.svg   the cutting diagram
    models/niche-shelving.ifc  shelves, brackets and anchors with product data (git-ignored)

Coordinates (mm): x along the wall as in the elevation drawing (x = 0 on the main wall, the niche
runs from 1100 to 3405), y out of the niche's back wall face, z up from the floor.
"""

import math
import uuid
from dataclasses import dataclass
from pathlib import Path

from lab.furniture import FlatBar, HardwareLine, Part
from lab.furniture import catalog_de as cat
from lab.furniture.checks import flat_bar_bracket, shelf_on_brackets
from lab.furniture.ifc import FurnitureModel
from lab.furniture.nesting import nest
from lab.furniture.outputs import (CUT_HEADER, cut_rows, md_table, mm, shopping_lines, shopping_md,
                                   write_cutlist_csv, write_cutting_svg)

HERE = Path(__file__).resolve().parent
SHOP = HERE / "shop"
IFC = HERE / "models" / "niche-shelving.ifc"
NS = uuid.UUID("8d3f5a61-2c7e-4b0a-9e51-4f0c3b9d7a22")

# ---------------------------------------------------------------- design (decided 2026-12-03 unless marked)
NICHE_X0 = 1100                         # the niche's left reveal in drawing x
BOARD = cat.DREISCHICHT_FICHTE_19
ANCHOR = (10, 120)                      # DuoXpand 10 x 120: drill diameter, length (length TO CONFIRM)
BARS = {"30x10": cat.FLAT_BAR_30x10, "30x8": FlatBar(30, 8), "40x5": FlatBar(40, 5)}


@dataclass(frozen=True)
class Design:
    """The design values. The defaults are the decided design; the workbench app varies them."""
    niche_w: float = 2305               # niche width, checked on site
    standoff: float = 50                # from each reveal
    shelf_d: float = 238                # decided 2026-12-18: 238 deep ...
    wall_gap: float = 12                # decided 2026-12-18: ... 12 mm off the wall: the 10 mm upstands sit in the gap
    s2: float = 1650                    # shelf undersides above the floor
    s3: float = 2080
    s4: float = 2510
    n_brackets: int = 6
    end_inset: float = 100              # first and last bracket centre from the shelf end
    # bracket: flat bar bent on the flat, arm under the shelf, upstand behind it ("legs up")
    bar: str = "30x10"
    arm: float = 200                    # mm; upstand and anchor measured from the arm's underside
    upstand: float = 135
    anchor_at: float = 95
    # loads
    books: float = 40.0                 # kg/m along the shelf, permanent
    heavy: float = 60.0                 # kg/m, a row of heavy items, as a second case

    @property
    def shelf_l(self) -> float:         # 2205
        return self.niche_w - 2 * self.standoff

    @property
    def undersides(self) -> dict[str, float]:
        return {"S2": self.s2, "S3": self.s3, "S4": self.s4}

    @property
    def bar_stock(self) -> FlatBar:
        return BARS[self.bar]


DECIDED = Design()

# finish
OIL_COVERAGE = 24.0                     # m2 per litre per coat (Osmo data sheet)
OIL_COATS = 2

ASSUMPTIONS = [
    "The 30 x 10 brackets are made to order: get a quote for the sizes in the shopping list before buying the rest "
    "(open item 5). Depth 238 with a 12 mm wall gap is decided (2026-12-18).",
    "The wall behind the niche is gypsum board over brick. The anchor length (120) assumes 12.5 mm board "
    "plus up to 25 mm of adhesive or cavity: drill a 6 mm test hole first and adjust (open item 1).",
    "Board stiffness: E = 9500 N/mm2 along the face grain and creep factor 0.8 are typical values, not "
    "this maker's data sheet.",
    "Bracket prices are an estimate until a maker quotes; the toom board price was read off a listing "
    "that didn't name the species.",
]


def bracket_xs(d: Design) -> list[float]:
    """Bracket centres from the shelf's left end."""
    step = (d.shelf_l - 2 * d.end_inset) / (d.n_brackets - 1)
    return [d.end_inset + i * step for i in range(d.n_brackets)]


def design(d: Design):
    shelves = Part("S", "Shelf", len(d.undersides), d.shelf_l, d.shelf_d, BOARD,
                   edges="sanded to 180, arrises broken, oiled",
                   notes="good (B) face up; front edge = factory or saw edge, sanded",
                   positions=[(NICHE_X0 + d.standoff, d.wall_gap, z) for z in d.undersides.values()])
    n = d.n_brackets * len(d.undersides)
    hardware = [
        HardwareLine("B", "Bracket", n, cat.BRACKET_L_30x10),
        HardwareLine("A", "Anchor", n, cat.FISCHER_DUOXPAND_10x120_T, "one per bracket, through the upstand"),
        HardwareLine("SC", "Screw, bracket to shelf", 2 * n, cat.SPAX_PAN_4x20, "two per bracket"),
    ]
    area = len(d.undersides) * (2 * d.shelf_l * d.shelf_d + 2 * (d.shelf_l + d.shelf_d) * BOARD.thickness) / 1e6
    litres = area * OIL_COATS / OIL_COVERAGE
    cans = math.ceil(litres / 0.375)
    hardware.append(HardwareLine("F", "Finish", cans, cat.OSMO_3032_375,
                                 f"{area:.1f} m2 x {OIL_COATS} coats = {litres:.2f} l"))
    return [shelves], hardware


def checks(d: Design):
    xs = bracket_xs(d)
    books = shelf_on_brackets(BOARD, d.shelf_l, d.shelf_d, xs, d.books)
    heavy = shelf_on_brackets(BOARD, d.shelf_l, d.shelf_d, xs, d.heavy)
    load_at = d.wall_gap + d.shelf_d / 2
    front = d.wall_gap + d.shelf_d
    br_books = flat_bar_bracket(d.bar_stock, max(books.reactions_n), load_at, front, d.anchor_at)
    br_heavy = flat_bar_bracket(d.bar_stock, max(heavy.reactions_n), load_at, front, d.anchor_at)
    alt = [(f"{w} × {t}, books", flat_bar_bracket(FlatBar(w, t), max(books.reactions_n), load_at, front, d.anchor_at))
           for w, t in [(30, 8), (40, 5)]]
    return books, heavy, br_books, br_heavy, alt


def build_ifc(d: Design, parts, hardware, path: Path = IFC) -> FurnitureModel:
    m = FurnitureModel("Niche shelving", NS, "Shelves and brackets generated by projects/niche-shelving/build.py")
    m.material("board", "3-Schichtplatte Fichte", "wood", (0.86, 0.74, 0.55))
    m.material("steel", "Steel, black powder-coated", "steel", (0.12, 0.12, 0.13))
    m.material("anchor", "Nylon anchor", "plastic", (0.55, 0.55, 0.58))
    shelf = parts[0]
    b, t = d.bar_stock.width, d.bar_stock.thickness
    for (ref, z), pos in zip(d.undersides.items(), shelf.positions):
        m.element("IfcFurniture", f"Shelf {ref}", f"shelf/{ref}",
                  [m.box(pos, (d.shelf_l, d.shelf_d, BOARD.thickness))], "board", predefined="SHELF",
                  tag=ref, product=BOARD.product)
        for i, bx in enumerate(bracket_xs(d), 1):
            x = NICHE_X0 + d.standoff + bx - b / 2
            foot = z - t                                  # arm underside
            items = [m.box((x, 0, foot), (b, d.arm, t)),        # arm, under the shelf
                     m.box((x, 0, foot + t), (b, t, d.upstand - t))]   # upstand, in the wall gap
            m.element("IfcDiscreteAccessory", f"Bracket {ref}.{i}", f"bracket/{ref}/{i}", items, "steel",
                      predefined="BRACKET", tag=f"B-{ref}.{i}", product=cat.BRACKET_L_30x10)
            m.element("IfcMechanicalFastener", f"Anchor {ref}.{i}", f"anchor/{ref}/{i}",
                      [m.cylinder_into_wall((x + b / 2, t, foot + d.anchor_at), ANCHOR[0], ANCHOR[1])], "anchor",
                      predefined="ANCHORBOLT", tag=f"A-{ref}.{i}", product=cat.FISCHER_DUOXPAND_10x120_T)
    m.write(path)
    return m


def shop_sheet(d: Design, parts, hardware, layout, results) -> str:
    books, heavy, br_books, br_heavy, alt = results
    lines = shopping_lines({"board": layout}, hardware, cat.ZUSCHNITT_CUT)
    shop_table, totals = shopping_md(lines)
    total = sum(totals.values())
    xs = bracket_xs(d)
    abs_x = [NICHE_X0 + d.standoff + x for x in xs]
    S = []
    S.append("# Niche shelving: shelves, shop sheet\n")
    S.append("Generated by `projects/niche-shelving/build.py`. Edit the script, not this file. "
             "Sizes in mm. Prices incl. VAT, looked up 2026-12-13.\n")
    S.append("## Assumptions to confirm before buying\n")
    S += [f"{i}. {a}" for i, a in enumerate(ASSUMPTIONS, 1)]
    S.append("\n## Cut list\n")
    S.append(md_table(CUT_HEADER, cut_rows(parts)))
    S.append("\nCSV: [shelves-cutlist.csv](shelves-cutlist.csv)\n")
    S.append("## Cutting plan\n")
    S.append(f"{len(layout.sheets)} sheet of {BOARD.product.spec}. Rip strips along the grain, then crosscut. "
             f"Kerf {mm(layout.kerf)}, edge trim {mm(layout.trim)}, {layout.cuts} cuts, waste {layout.waste:.0%}. "
             "Leftovers: " + ", ".join(f"{a} × {b}" for a, b in layout.offcuts) + ".\n")
    S.append("At the Zuschnitt: ask them to trim one long factory edge first, then rip "
             f"{len(d.undersides)} strips at {d.shelf_d}, then crosscut each to {d.shelf_l}. Keep the leftovers: a spare shelf strip and test pieces for the oil.\n")
    S.append("![Cutting diagram](shelves-cutting.svg)\n")
    S.append("## Shopping list\n")
    S.append(shop_table)
    S.append(f"\n**Total about {total:.0f} EUR**: " + ", ".join(f"{v:.0f} {k}" for k, v in sorted(totals.items()))
             + ". Tools and the test-hole drill bit are not included.\n")
    S.append("## Checks\n")
    S.append(f"Shelf: continuous beam on {d.n_brackets} brackets, spans {', '.join(mm(s) for s in books.spans)}, "
             f"overhangs {mm(d.end_inset)}. Sag looks wrong above span/600.\n")
    S.append(md_table(
        ["Case", "Sag at loading", "Sag after creep", "Limit", "Max load per bracket", "OK"],
        [[f"Books {d.books:g} kg/m", books.sag_short_mm, books.sag_long_mm, books.sag_limit_mm,
          f"{max(books.reactions_n) / 9.81:.1f} kg", "yes" if books.ok else "**no**"],
         [f"Heavy {d.heavy:g} kg/m", heavy.sag_short_mm, heavy.sag_long_mm, heavy.sag_limit_mm,
          f"{max(heavy.reactions_n) / 9.81:.1f} kg", "yes" if heavy.ok else "**no**"]]))
    S.append(f"\nBracket: flat bar {mm(d.bar_stock.width)} × {mm(d.bar_stock.thickness)} {d.bar_stock.grade}, bent on the flat, "
             f"arm {d.arm}, anchor {d.anchor_at} above the arm's underside. Steel stress at 1.5 × load; "
             "droop of the shelf's front edge from the bracket bending (limit 1.5).\n")
    S.append(md_table(
        ["Case", "Steel stress", "Limit", "Droop at front", "Anchor pull", "Anchor shear", "Pressure on board", "OK"],
        [[name, f"{r.stress_design} N/mm2", r.stress_limit, f"{r.droop_front_mm} mm", f"{r.anchor_tension_n} N",
          f"{r.anchor_shear_n} N", f"{r.wall_pressure} N/mm2", "yes" if r.ok else "**no**"]
         for name, r in [(f"{mm(d.bar_stock.width)} × {mm(d.bar_stock.thickness)}, books", br_books),
                         (f"{mm(d.bar_stock.width)} × {mm(d.bar_stock.thickness)}, heavy", br_heavy)]
         + [(f"{n} (for comparison)", r) for n, r in alt]]))
    S.append("\nThe anchor pull is well within what a 10 mm frame anchor takes in brick, if it reaches the brick. "
             "The pressure under the bracket's foot is what the gypsum board must carry: fine on solid adhesive, "
             "not over a hollow. The test hole tells which.\n")
    S.append("## Positions\n")
    S.append("Bracket centres, measured from the niche's left reveal: "
             + ", ".join(mm(round(x + d.standoff)) for x in xs)
             + f" (in drawing x: {', '.join(mm(round(x)) for x in abs_x)}). Same for all three shelves.\n")
    S.append(md_table(["Shelf", "Underside", "Arm underside", "Anchor hole", "Top of upstand"],
                      [[r, z, z - d.bar_stock.thickness, z - d.bar_stock.thickness + d.anchor_at, z - d.bar_stock.thickness + d.upstand]
                       for r, z in d.undersides.items()]))
    S.append("\n## Build steps\n")
    holes = [mm(z - d.bar_stock.thickness + d.anchor_at) for z in d.undersides.values()]
    screw_len = float(cat.SPAX_PAN_4x20.spec.split("x")[1].split()[0])
    pilot = mm(screw_len - d.bar_stock.thickness)
    S += [f"{i}. {s}" for i, s in enumerate([
        "Drill the 6 mm test hole behind one bracket position: note the board thickness, the cavity and "
        "whether the brick is solid or perforated. Confirm the anchor length.",
        "Sand the shelves to 180, break the arrises with the sanding block, then oil all faces and edges "
        "(two thin coats, wipe off the excess, let each cure overnight). Oil a leftover first to see the colour.",
        f"Mark the lowest row (anchor holes at {holes[0]}) with a laser or a long level. Mark the bracket "
        "centres from the left reveal.",
        "Drill 10 mm through each bracket's hole into the wall (push-through fixing), clear the dust, "
        "set the DuoXpand and tighten. Shim behind a bracket's foot where the wall is hollow so all arms "
        "are in one plane.",
        "Check the arms with a straightedge across all six. Lay the shelf on, push it back against the "
        f"upstands, centre it ({d.standoff} to each reveal), pre-drill 3 mm, {pilot} deep, and screw from below.",
        f"Repeat for the rows at {' and '.join(holes[1:])}.",
    ], 1)]
    S.append("\n## Quality checks\n")
    S += ["- Each row level within 1 mm over 2.2 m; the three rows parallel.",
          f"- The gap to each reveal {d.standoff} ± 2, the same left and right.",
          "- The shelf fronts in one plane (check with a long straightedge, top to bottom).",
          "- Load one shelf with books for a day, then sight along the front edge."]
    S.append("\n## Safety\n")
    S += ["- Dust mask when sanding; goggles when drilling overhead.",
          "- Check for cables and pipes before drilling (detector; usual zones run vertical and horizontal "
          "from switches and sockets).",
          "- Oily rags can self-ignite: dry them flat outdoors or keep them in water."]
    return "\n".join(S) + "\n"


def main():
    d = DECIDED
    parts, hardware = design(d)
    layout = nest(parts)
    results = checks(d)
    SHOP.mkdir(exist_ok=True)
    write_cutlist_csv(parts, SHOP / "shelves-cutlist.csv")
    write_cutting_svg(layout, SHOP / "shelves-cutting.svg", "Niche shelving: shelves, cutting plan")
    (SHOP / "shelves.md").write_text(shop_sheet(d, parts, hardware, layout, results))
    build_ifc(d, parts, hardware)
    books, heavy, br_books, br_heavy, alt = results
    print(f"shelf sag after creep: books {books.sag_long_mm} mm, heavy {heavy.sag_long_mm} mm "
          f"(limit {books.sag_limit_mm}); max bracket load {max(heavy.reactions_n) / 9.81:.1f} kg")
    print(f"bracket {d.bar_stock.width:g}x{d.bar_stock.thickness:g}: stress {br_heavy.stress_design} N/mm2, droop "
          f"{br_heavy.droop_front_mm} mm (heavy), {br_books.droop_front_mm} mm (books); ok={br_heavy.ok}")
    print(f"cutting: {len(layout.sheets)} sheet(s), {layout.cuts} cuts, waste {layout.waste:.0%}")
    print(f"wrote {SHOP.relative_to(HERE.parent.parent)}/ and {IFC.relative_to(HERE.parent.parent)}")


# ---------------------------------------------------------------- workbench app (apps/workbench)
# The app reads WORKBENCH for the inputs form and calls workbench(values, out_dir) on every change.
# It never writes shop/ or models/: a build from the app goes to out_dir only.

def _p(key, label, group, unit="mm", step=1, lo=None, hi=None, note="", kind="number", choices=None):
    return {"key": key, "label": label, "group": group, "unit": unit, "step": step, "min": lo, "max": hi,
            "note": note, "type": kind, "choices": choices, "default": getattr(DECIDED, key)}


WORKBENCH = {
    "title": "Niche shelving",
    "summary": "Shelves 2 to 4 on flat-bar brackets in the kitchen niche: inputs, checks, cut list, "
               "shopping list, drawings and the IFC model from build.py.",
    "params": [
        _p("niche_w", "Niche width", "Niche", lo=1200, hi=3000, note="checked on site"),
        _p("standoff", "Gap to each reveal", "Niche", lo=0, hi=200),
        _p("shelf_d", "Shelf depth", "Shelves", lo=150, hi=400, note="decided 2026-12-18"),
        _p("wall_gap", "Gap to the wall", "Shelves", lo=10, hi=40, note="the upstands sit in it"),
        _p("s2", "Underside S2", "Shelves", step=10, lo=900, hi=2700),
        _p("s3", "Underside S3", "Shelves", step=10, lo=900, hi=2700),
        _p("s4", "Underside S4", "Shelves", step=10, lo=900, hi=2700),
        _p("n_brackets", "Brackets per shelf", "Brackets", unit="", lo=2, hi=12),
        _p("end_inset", "End bracket from shelf end", "Brackets", lo=30, hi=400),
        _p("bar", "Flat bar", "Brackets", unit="", kind="choice", choices=list(BARS),
           note="only 30 x 10 has a product line"),
        _p("arm", "Arm length", "Brackets", lo=100, hi=350),
        _p("upstand", "Upstand", "Brackets", lo=60, hi=250),
        _p("anchor_at", "Anchor above arm", "Brackets", lo=30, hi=240),
        _p("books", "Books", "Loads", unit="kg/m", lo=0, hi=150),
        _p("heavy", "Heavy row", "Loads", unit="kg/m", lo=0, hi=200),
    ],
}


def _design_from(values: dict) -> Design:
    kw = {}
    for p in WORKBENCH["params"]:
        k = p["key"]
        if k not in values:
            continue
        v = values[k]
        if p["type"] == "choice":
            if v not in p["choices"]:
                raise ValueError(f"{p['label']}: choose one of {', '.join(p['choices'])}")
        else:
            v = float(v)
            if (p["min"] is not None and v < p["min"]) or (p["max"] is not None and v > p["max"]):
                raise ValueError(f"{p['label']}: {v:g} is outside {p['min']:g} to {p['max']:g} {p['unit']}")
            if isinstance(getattr(DECIDED, k), int):
                v = int(round(v))
            elif v == int(v):
                v = int(v)
        kw[k] = v
    d = Design(**kw)
    if not d.s2 < d.s3 < d.s4:
        raise ValueError("The shelves must go up: S2 below S3 below S4")
    if d.shelf_l - 2 * d.end_inset <= 0:
        raise ValueError("The end brackets overlap: lower the inset or widen the niche")
    if d.anchor_at >= d.upstand:
        raise ValueError("The anchor must sit inside the upstand: lower it or make the upstand taller")
    return d


def workbench(values: dict, out_dir: Path) -> dict:
    """Build the design from the app's values; the IFC goes to out_dir. Returns the views as data."""
    from lab.furniture.outputs import cutting_svg, shopping_lines
    from lab.workbench import ortho_svg, row, table

    d = _design_from(values)
    parts, hardware = design(d)
    layout = nest(parts)
    books, heavy, br_books, br_heavy, alt = checks(d)
    model = build_ifc(d, parts, hardware, out_dir / "niche-shelving.ifc")
    els = model.elements
    by = lambda prefix: [e["guid"] for e in els if e["key"].startswith(prefix)]   # noqa: E731
    shelf = {r: by(f"shelf/{r}") for r in d.undersides}
    row_of = {r: by(f"shelf/{r}") + by(f"bracket/{r}/") + by(f"anchor/{r}/") for r in d.undersides}
    shelves, brackets, anchors = by("shelf/"), by("bracket/"), by("anchor/")

    cut = table("cutlist", "Cut list", CUT_HEADER, [row(r, shelves) for r in cut_rows(parts)])
    lines = shopping_lines({"board": layout}, hardware, cat.ZUSCHNITT_CUT)
    ids_for = {"Sheet": shelves, "Cuts": shelves, "Bracket": brackets, "Anchor": anchors,
               "Screw, bracket to shelf": brackets, "Finish": shelves}
    shop_rows, total = [], 0.0
    for what, units, prod, note in lines:
        cost = None if prod.price is None else round(units * prod.price, 2)
        total += cost or 0
        shop_rows.append(row([what, f"{units} × {prod.unit}", f"{prod.brand}: {prod.name}", prod.spec,
                              prod.supplier, prod.price, cost, prod.price_status, note], ids_for.get(what, []),
                             link=prod.url or None))
    shop = table("shopping", "Shopping list",
                 ["Item", "Buy", "Product", "Ask for", "Where", "EUR/unit", "EUR", "Price", "Note"], shop_rows)
    xs = bracket_xs(d)
    pos = table("positions", "Positions",
                ["Shelf", "Underside", "Arm underside", "Anchor hole", "Top of upstand"],
                [row([r, z, z - d.bar_stock.thickness, z - d.bar_stock.thickness + d.anchor_at,
                      z - d.bar_stock.thickness + d.upstand], row_of[r]) for r, z in d.undersides.items()])

    bar = f"{mm(d.bar_stock.width)} × {mm(d.bar_stock.thickness)}"
    shelf_checks = table("shelf-checks", "Shelf sag",
                         ["Case", "Sag at loading", "Sag after creep", "Limit", "Max load per bracket", "OK"],
                         [row([f"Books {d.books:g} kg/m", r.sag_short_mm, r.sag_long_mm, r.sag_limit_mm,
                               f"{max(r.reactions_n) / 9.81:.1f} kg", r.ok], shelves, ok=r.ok)
                          for r in (books, heavy)])
    shelf_checks["rows"][1]["cells"][0] = f"Heavy {d.heavy:g} kg/m"
    br_rows = [(f"{bar}, books", br_books, True), (f"{bar}, heavy", br_heavy, True)]
    br_rows += [(f"{n} (for comparison)", r, False) for n, r in alt]
    bracket_checks = table("bracket-checks", "Bracket",
                           ["Case", "Steel stress", "Limit", "Droop at front", "Anchor pull", "Anchor shear",
                            "Pressure on board", "OK"],
                           [row([n, r.stress_design, r.stress_limit, r.droop_front_mm, r.anchor_tension_n,
                                 r.anchor_shear_n, r.wall_pressure, r.ok], brackets if live else [],
                                ok=r.ok if live else None)
                            for n, r, live in br_rows])
    for t, units in [(shelf_checks, ["", "mm", "mm", "mm", "", ""]),
                     (bracket_checks, ["", "N/mm2", "N/mm2", "mm", "N", "N", "N/mm2", ""])]:
        t["units"] = units

    piece_ids = {"S": [shelf[r][0] for r in d.undersides]}
    wall = {"x0": NICHE_X0, "x1": NICHE_X0 + d.niche_w}
    drawings = [
        {"id": "elevation", "title": "Elevation",
         "svg": ortho_svg(els, "front", "Front elevation, looking at the niche's back wall",
                          frame={"x": (wall["x0"], wall["x1"]), "floor": 0})},
        {"id": "section", "title": "Section A–A",
         "svg": ortho_svg(els, "side", f"Section A–A through the first bracket (x = {mm(round(NICHE_X0 + d.standoff + xs[0]))})",
                          cut_x=NICHE_X0 + d.standoff + xs[0], frame={"wall": 0, "floor": 0})},
        {"id": "cutting", "title": "Cutting plan",
         "svg": cutting_svg(layout, "Cutting plan", piece_ids=piece_ids, app=True)},
    ]
    ok_all = books.ok and heavy.ok and br_books.ok and br_heavy.ok
    summary = [
        {"label": "Checks", "value": "all pass" if ok_all else "a check fails", "ok": ok_all},
        {"label": "Sag after creep (heavy)", "value": f"{heavy.sag_long_mm} of {heavy.sag_limit_mm} mm", "ok": heavy.ok},
        {"label": "Bracket droop (heavy)", "value": f"{br_heavy.droop_front_mm} of 1.5 mm", "ok": br_heavy.ok},
        {"label": "Cost", "value": f"about {total:.0f} EUR"},
        {"label": "Board", "value": f"{len(layout.sheets)} sheet, waste {layout.waste:.0%}"},
    ]
    return {"elements": els, "tables": [cut, shop, pos], "checks": [shelf_checks, bracket_checks],
            "drawings": drawings, "summary": summary, "notes": ASSUMPTIONS,
            "model": "niche-shelving.ifc"}


if __name__ == "__main__":
    main()

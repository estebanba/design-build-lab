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
NICHE_X0, NICHE_W = 1100, 2305          # niche width checked on site
STANDOFF = 50                           # from each reveal
SHELF_L = NICHE_W - 2 * STANDOFF        # 2205
SHELF_D = 238                           # decided 2026-12-18: 238 deep ...
WALL_GAP = 12                           # decided 2026-12-18: ... 12 mm off the wall: the 10 mm upstands sit in the gap
UNDERSIDES = {"S2": 1650, "S3": 2080, "S4": 2510}
N_BRACKETS, END_INSET = 6, 100
BOARD = cat.DREISCHICHT_FICHTE_19

# bracket: flat bar bent on the flat, arm under the shelf, upstand behind it ("legs up")
BAR = cat.FLAT_BAR_30x10
ARM, UPSTAND, ANCHOR_AT = 200, 135, 95  # mm; upstand and anchor measured from the arm's underside
ANCHOR = (10, 120)                      # DuoXpand 10 x 120: drill diameter, length (length TO CONFIRM)

# loads
BOOKS = 40.0                            # kg/m along the shelf, permanent
HEAVY = 60.0                            # kg/m, a row of heavy items, as a second case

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


def bracket_xs() -> list[float]:
    """Bracket centres from the shelf's left end."""
    step = (SHELF_L - 2 * END_INSET) / (N_BRACKETS - 1)
    return [END_INSET + i * step for i in range(N_BRACKETS)]


def design():
    shelves = Part("S", "Shelf", len(UNDERSIDES), SHELF_L, SHELF_D, BOARD,
                   edges="sanded to 180, arrises broken, oiled",
                   notes="good (B) face up; front edge = factory or saw edge, sanded",
                   positions=[(NICHE_X0 + STANDOFF, WALL_GAP, z) for z in UNDERSIDES.values()])
    n = N_BRACKETS * len(UNDERSIDES)
    hardware = [
        HardwareLine("B", "Bracket", n, cat.BRACKET_L_30x10),
        HardwareLine("A", "Anchor", n, cat.FISCHER_DUOXPAND_10x120_T, "one per bracket, through the upstand"),
        HardwareLine("SC", "Screw, bracket to shelf", 2 * n, cat.SPAX_PAN_4x20, "two per bracket"),
    ]
    area = len(UNDERSIDES) * (2 * SHELF_L * SHELF_D + 2 * (SHELF_L + SHELF_D) * BOARD.thickness) / 1e6
    litres = area * OIL_COATS / OIL_COVERAGE
    cans = math.ceil(litres / 0.375)
    hardware.append(HardwareLine("F", "Finish", cans, cat.OSMO_3032_375,
                                 f"{area:.1f} m2 x {OIL_COATS} coats = {litres:.2f} l"))
    return [shelves], hardware


def checks():
    xs = bracket_xs()
    books = shelf_on_brackets(BOARD, SHELF_L, SHELF_D, xs, BOOKS)
    heavy = shelf_on_brackets(BOARD, SHELF_L, SHELF_D, xs, HEAVY)
    load_at = WALL_GAP + SHELF_D / 2
    front = WALL_GAP + SHELF_D
    br_books = flat_bar_bracket(BAR, max(books.reactions_n), load_at, front, ANCHOR_AT)
    br_heavy = flat_bar_bracket(BAR, max(heavy.reactions_n), load_at, front, ANCHOR_AT)
    alt = [(f"{w} × {t}, books", flat_bar_bracket(FlatBar(w, t), max(books.reactions_n), load_at, front, ANCHOR_AT))
           for w, t in [(30, 8), (40, 5)]]
    return books, heavy, br_books, br_heavy, alt


def build_ifc(parts, hardware):
    m = FurnitureModel("Niche shelving", NS, "Shelves and brackets generated by projects/niche-shelving/build.py")
    m.material("board", "3-Schichtplatte Fichte", "wood", (0.86, 0.74, 0.55))
    m.material("steel", "Steel, black powder-coated", "steel", (0.12, 0.12, 0.13))
    m.material("anchor", "Nylon anchor", "plastic", (0.55, 0.55, 0.58))
    shelf = parts[0]
    b, t = BAR.width, BAR.thickness
    for (ref, z), pos in zip(UNDERSIDES.items(), shelf.positions):
        m.element("IfcFurniture", f"Shelf {ref}", f"shelf/{ref}",
                  [m.box(pos, (SHELF_L, SHELF_D, BOARD.thickness))], "board", predefined="SHELF",
                  tag=ref, product=BOARD.product)
        for i, bx in enumerate(bracket_xs(), 1):
            x = NICHE_X0 + STANDOFF + bx - b / 2
            foot = z - t                                  # arm underside
            items = [m.box((x, 0, foot), (b, ARM, t)),        # arm, under the shelf
                     m.box((x, 0, foot + t), (b, t, UPSTAND - t))]   # upstand, in the wall gap
            m.element("IfcDiscreteAccessory", f"Bracket {ref}.{i}", f"bracket/{ref}/{i}", items, "steel",
                      predefined="BRACKET", tag=f"B-{ref}.{i}", product=cat.BRACKET_L_30x10)
            m.element("IfcMechanicalFastener", f"Anchor {ref}.{i}", f"anchor/{ref}/{i}",
                      [m.cylinder_into_wall((x + b / 2, t, foot + ANCHOR_AT), ANCHOR[0], ANCHOR[1])], "anchor",
                      predefined="ANCHORBOLT", tag=f"A-{ref}.{i}", product=cat.FISCHER_DUOXPAND_10x120_T)
    m.write(IFC)


def shop_sheet(parts, hardware, layout, results) -> str:
    books, heavy, br_books, br_heavy, alt = results
    lines = shopping_lines({"board": layout}, hardware, cat.ZUSCHNITT_CUT)
    shop_table, totals = shopping_md(lines)
    total = sum(totals.values())
    xs = bracket_xs()
    abs_x = [NICHE_X0 + STANDOFF + x for x in xs]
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
             f"{len(UNDERSIDES)} strips at {SHELF_D}, then crosscut each to {SHELF_L}. Keep the leftovers: a spare shelf strip and test pieces for the oil.\n")
    S.append("![Cutting diagram](shelves-cutting.svg)\n")
    S.append("## Shopping list\n")
    S.append(shop_table)
    S.append(f"\n**Total about {total:.0f} EUR**: " + ", ".join(f"{v:.0f} {k}" for k, v in sorted(totals.items()))
             + ". Tools and the test-hole drill bit are not included.\n")
    S.append("## Checks\n")
    S.append(f"Shelf: continuous beam on {N_BRACKETS} brackets, spans {', '.join(mm(s) for s in books.spans)}, "
             f"overhangs {mm(END_INSET)}. Sag looks wrong above span/600.\n")
    S.append(md_table(
        ["Case", "Sag at loading", "Sag after creep", "Limit", "Max load per bracket", "OK"],
        [[f"Books {BOOKS:g} kg/m", books.sag_short_mm, books.sag_long_mm, books.sag_limit_mm,
          f"{max(books.reactions_n) / 9.81:.1f} kg", "yes" if books.ok else "**no**"],
         [f"Heavy {HEAVY:g} kg/m", heavy.sag_short_mm, heavy.sag_long_mm, heavy.sag_limit_mm,
          f"{max(heavy.reactions_n) / 9.81:.1f} kg", "yes" if heavy.ok else "**no**"]]))
    S.append(f"\nBracket: flat bar {mm(BAR.width)} × {mm(BAR.thickness)} {BAR.grade}, bent on the flat, "
             f"arm {ARM}, anchor {ANCHOR_AT} above the arm's underside. Steel stress at 1.5 × load; "
             "droop of the shelf's front edge from the bracket bending (limit 1.5).\n")
    S.append(md_table(
        ["Case", "Steel stress", "Limit", "Droop at front", "Anchor pull", "Anchor shear", "Pressure on board", "OK"],
        [[name, f"{r.stress_design} N/mm2", r.stress_limit, f"{r.droop_front_mm} mm", f"{r.anchor_tension_n} N",
          f"{r.anchor_shear_n} N", f"{r.wall_pressure} N/mm2", "yes" if r.ok else "**no**"]
         for name, r in [(f"{mm(BAR.width)} × {mm(BAR.thickness)}, books", br_books),
                         (f"{mm(BAR.width)} × {mm(BAR.thickness)}, heavy", br_heavy)]
         + [(f"{n} (for comparison)", r) for n, r in alt]]))
    S.append("\nThe anchor pull is well within what a 10 mm frame anchor takes in brick, if it reaches the brick. "
             "The pressure under the bracket's foot is what the gypsum board must carry: fine on solid adhesive, "
             "not over a hollow. The test hole tells which.\n")
    S.append("## Positions\n")
    S.append("Bracket centres, measured from the niche's left reveal: "
             + ", ".join(mm(round(x + STANDOFF)) for x in xs)
             + f" (in drawing x: {', '.join(mm(round(x)) for x in abs_x)}). Same for all three shelves.\n")
    S.append(md_table(["Shelf", "Underside", "Arm underside", "Anchor hole", "Top of upstand"],
                      [[r, z, z - BAR.thickness, z - BAR.thickness + ANCHOR_AT, z - BAR.thickness + UPSTAND]
                       for r, z in UNDERSIDES.items()]))
    S.append("\n## Build steps\n")
    holes = [mm(z - BAR.thickness + ANCHOR_AT) for z in UNDERSIDES.values()]
    screw_len = float(cat.SPAX_PAN_4x20.spec.split("x")[1].split()[0])
    pilot = mm(screw_len - BAR.thickness)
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
        f"upstands, centre it ({STANDOFF} to each reveal), pre-drill 3 mm, {pilot} deep, and screw from below.",
        f"Repeat for the rows at {' and '.join(holes[1:])}.",
    ], 1)]
    S.append("\n## Quality checks\n")
    S += ["- Each row level within 1 mm over 2.2 m; the three rows parallel.",
          f"- The gap to each reveal {STANDOFF} ± 2, the same left and right.",
          "- The shelf fronts in one plane (check with a long straightedge, top to bottom).",
          "- Load one shelf with books for a day, then sight along the front edge."]
    S.append("\n## Safety\n")
    S += ["- Dust mask when sanding; goggles when drilling overhead.",
          "- Check for cables and pipes before drilling (detector; usual zones run vertical and horizontal "
          "from switches and sockets).",
          "- Oily rags can self-ignite: dry them flat outdoors or keep them in water."]
    return "\n".join(S) + "\n"


def main():
    parts, hardware = design()
    layout = nest(parts)
    results = checks()
    SHOP.mkdir(exist_ok=True)
    write_cutlist_csv(parts, SHOP / "shelves-cutlist.csv")
    write_cutting_svg(layout, SHOP / "shelves-cutting.svg", "Niche shelving: shelves, cutting plan")
    (SHOP / "shelves.md").write_text(shop_sheet(parts, hardware, layout, results))
    build_ifc(parts, hardware)
    books, heavy, br_books, br_heavy, alt = results
    print(f"shelf sag after creep: books {books.sag_long_mm} mm, heavy {heavy.sag_long_mm} mm "
          f"(limit {books.sag_limit_mm}); max bracket load {max(heavy.reactions_n) / 9.81:.1f} kg")
    print(f"bracket {BAR.width:g}x{BAR.thickness:g}: stress {br_heavy.stress_design} N/mm2, droop "
          f"{br_heavy.droop_front_mm} mm (heavy), {br_books.droop_front_mm} mm (books); ok={br_heavy.ok}")
    print(f"cutting: {len(layout.sheets)} sheet(s), {layout.cuts} cuts, waste {layout.waste:.0%}")
    print(f"wrote {SHOP.relative_to(HERE.parent.parent)}/ and {IFC.relative_to(HERE.parent.parent)}")


if __name__ == "__main__":
    main()

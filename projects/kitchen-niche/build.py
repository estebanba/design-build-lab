"""Kitchen niche, from one source: the shelves (sub-project 1), the bench and corner (sub-project 2),
and the wall around them as context.

    uv run python projects/kitchen-niche/build.py
    uv run python -m lab.ifc check projects/kitchen-niche/models/kitchen-niche.ifc

Writes:
    shop/shelves.md            shop sheet: assumptions, cut list, cutting plan, shopping list, checks,
                               positions, steps (generated: edit this script, not the file)
    shop/shelves-cutlist.csv   the cut list
    shop/shelves-cutting.svg   the cutting diagram
    shop/bench.md              the same for the bench and corner (tray bay, tower, counter, bench, back blade)
    shop/bench-cutlist.csv, shop/bench-cutting.svg
    models/kitchen-niche.ifc  the whole niche: shelves, brackets and anchors, the base panels, and the walls
                               and floor as context, each sub-project an IfcGroup (git-ignored)

Coordinates (mm): x along the wall as in the elevation drawing (x = 0 on the main wall, the niche
runs from 1100 to 3405), y out of the niche's back wall face, z up from the floor.
"""

import math
import numpy as np
import uuid
from dataclasses import dataclass
from pathlib import Path

from lab.furniture import BoxPanel, FlatBar, HardwareLine, Part, parts_from_panels
from lab.furniture import catalog_de as cat
from lab.furniture.checks import flat_bar_bracket, panel_point_load, shelf_on_brackets
from lab.furniture.ifc import FurnitureModel, ShapeRecorder
from lab.furniture.nesting import cut_linear, nest
from lab.furniture.outputs import (CUT_HEADER, cut_rows, md_table, mm, shopping_lines, shopping_md,
                                   write_cutlist_csv, write_cutting_svg)

HERE = Path(__file__).resolve().parent
SHOP = HERE / "shop"
IFC = HERE / "models" / "kitchen-niche.ifc"
NS = uuid.UUID("8d3f5a61-2c7e-4b0a-9e51-4f0c3b9d7a22")

# ---------------------------------------------------------------- the room (as drawn; context, not built)
# x along the wall from the main wall (0), y out of the niche's back wall face, z up from the floor (mm)
STEP_X0 = 300                           # the step starts 300 right of x = 0 and runs to the niche (800 wide)
STEP_Y = 250                            # the step's face and both reveals stand 250 from the niche back wall
MAIN_WALL_Y = 400                       # the main wall's face: also the front plane of the base
RETURN_W = 150                          # niche right reveal to the window wall: TO MEASURE
CEILING = 3000                          # TO MEASURE
WALL_T = 150                            # drawn thickness behind each face, for context only
ROOM_Y = 1400                           # how far the window wall and floor are drawn into the room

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
    # bench and corner (the 13 Nov design; proposed, not decided: board and plinth open)
    tower_w: float = 400                # corner tower in the first 400 of the niche
    counter_top: float = 869            # the 869 line: counter and back blade level across 3 m
    front_z: float = 450                # the 450 line: fronts of bay, tower and bench, and the seat
    tower_shelf_top: float = 639
    bench_inset: float = 100            # the bench stops this short of the right reveal
    lids: int = 3                       # lift-up lids over the bench
    blade_bottom: float = 380           # the back blade runs from here up to the 869 line
    person: float = 100.0               # kg standing or kneeling on one lid, mid-span
    corner: str = "open"                # one of CORNERS: the 13 Nov design until one is chosen

    @property
    def shelf_l(self) -> float:         # 2205
        return self.niche_w - 2 * self.standoff

    @property
    def undersides(self) -> dict[str, float]:
        return {"S2": self.s2, "S3": self.s3, "S4": self.s4}

    @property
    def bar_stock(self) -> FlatBar:
        return BARS[self.bar]

    @property
    def bench_x(self) -> tuple[float, float]:
        return NICHE_X0 + self.tower_w, NICHE_X0 + self.niche_w - self.bench_inset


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
    "The bracket's inner bend radius is taken as 10 (one bar thickness, cold bent). It would cut into the shelf's "
    "back edge, so the shelf gets a 10 x 10 chamfer under its back edge; ask the maker for the radius: up to 10 "
    "the chamfer covers it (2026-12-22).",
]


def bracket_xs(d: Design) -> list[float]:
    """Bracket centres from the shelf's left end."""
    step = (d.shelf_l - 2 * d.end_inset) / (d.n_brackets - 1)
    return [d.end_inset + i * step for i in range(d.n_brackets)]


def design(d: Design):
    shelves = Part("S", "Shelf", len(d.undersides), d.shelf_l, d.shelf_d, BOARD,
                   edges="sanded to 180, arrises broken, oiled",
                   notes="good (B) face up; front edge = factory or saw edge, sanded"
                         + (f"; back underside edge chamfered {shelf_chamfer(d):g} x {shelf_chamfer(d):g} (clears the "
                            "bracket's bend)" if shelf_chamfer(d) else ""),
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


# ---------------------------------------------------------------- bench and corner (sub-project 2)
LID_GAP = 3                             # between lids, and around them
SEAT_EDGE_NOTE = "front edge on show: round r 3 on top, finger chamfer 15 x 12 underneath (the lid sits flush on the front)"
BATTEN = 44                             # planed spruce 44 x 44 for the bench frame
HINGE_STRIP = 60                        # fixed strip at the back of the seat; the lids hinge on it
BATTEN_STOCK = 2500

# The corner: the tray bay in the step and the tower in the first 400 of the niche, under the counter.
# Five options on the same footprint (proposals, 2026-12-19). "open" is the 13 Nov design.
CORNERS = {
    "open": {
        "title": "1. Open bin (13 Nov design)",
        "what": "One front across bay and tower up to the 450 line; above it the tray bay is open for trays on "
                "edge and the tower is open, with one fixed shelf. The deep part is reached over the front.",
        "access": "Reach over the front; the bottom of the tower is a deep bin",
        "safety": "No moving parts",
        "effort": "Easiest: screws only",
    },
    "doors": {
        "title": "2. Tower door and shelves",
        "what": "The tower gets a full-height door on soft-close cup hinges and two adjustable shelves; the bay "
                "keeps its low front and gets two tray dividers.",
        "access": "Everything in the tower at a glance; a closed, tidy front",
        "safety": "Soft-close hinges: no slamming",
        "effort": "35 mm cup holes (Forstner bit, a drilling jig) and a row of shelf-pin holes",
    },
    "drawers": {
        "title": "3. Three drawers in the tower",
        "what": "Three drawers on full-extension runners with soft stop fill the tower; the bay keeps its low front "
                "and gets two tray dividers.",
        "access": "Best: each drawer comes fully out, nothing is lost at the back",
        "safety": "Soft stop; a drawer can be climbed on: keep it closed (child)",
        "effort": "Hardest: three drawer boxes square to 1 mm, runners set level",
    },
    "liftlid": {
        "title": "4. Lift-up counter over a deep bin",
        "what": "The counter over the tower becomes a lid (piano hinge at the back, soft-close stay) over a closed "
                "bin with a lift-out shelf; the front is closed to the counter. The bay keeps its low front.",
        "access": "From above: good for long or bulky things, bad for what sits on the counter",
        "safety": "Lid stay required (same as the bench lids)",
        "effort": "Easy: like a bench lid",
    },
    "cubbies": {
        "title": "5. Tray slots and open cubbies",
        "what": "The bay gets three vertical tray slots; the tower front is open with two fixed shelves, three "
                "cubbies for baskets. Only the bay has a front.",
        "access": "Open, fast; baskets make it tidy",
        "safety": "No moving parts",
        "effort": "Easy: screws, slots spaced with a block",
    },
}


def corner_panels(d: Design) -> list[BoxPanel]:
    T = BOARD.thickness
    x0, xs1 = STEP_X0, NICHE_X0
    xt1 = NICHE_X0 + d.tower_w
    yr, yf = STEP_Y, MAIN_WALL_Y
    yc = yf - T
    cz = d.counter_top - T
    inner = d.tower_w - 2 * T
    c = d.corner
    p: list[BoxPanel] = []
    # carcasses: bay and tower (the same in every option)
    for x in (x0, xs1 - T):
        p.append(BoxPanel("A", "Bay side", "Tray bay", (x, yr, 0, T, yc - yr, cz)))
    p.append(BoxPanel("B", "Bay back", "Tray bay", (x0 + T, yr, T, xs1 - x0 - 2 * T, T, cz - T)))
    p.append(BoxPanel("C", "Bay bottom", "Tray bay", (x0 + T, yr + T, 0, xs1 - x0 - 2 * T, yc - yr - T, T)))
    for x in (xs1, xt1 - T):
        p.append(BoxPanel("E", "Tower side", "Corner tower", (x, 0, 0, T, yc, cz)))
    p.append(BoxPanel("F", "Tower back", "Corner tower", (xs1 + T, 0, T, inner, T, cz - T)))
    p.append(BoxPanel("G", "Tower bottom", "Corner tower", (xs1 + T, T, 0, inner, yc - T, T)))
    # tray dividers in the bay (vertical slots), evenly spaced
    n_div = {"doors": 2, "drawers": 2, "cubbies": 3}.get(c, 0)
    bay_w = xs1 - x0 - 2 * T
    for k in range(1, n_div + 1):
        x = x0 + T + k * (bay_w - n_div * T) / (n_div + 1) + (k - 1) * T
        p.append(BoxPanel("V", "Tray divider", "Tray bay", (x, yr + T, T, T, yc - yr - T, cz - 2 * T - 100),
                          "front edge"))
    # fronts
    if c == "open":
        p.append(BoxPanel("J", "Front, bay and tower", "Fronts and counter", (x0, yc, 0, xt1 - x0, T, d.front_z),
                          "top edge: the 450 line"))
    else:
        p.append(BoxPanel("J", "Front, bay", "Fronts and counter", (x0, yc, 0, xs1 - x0, T, d.front_z),
                          "top edge: the 450 line"))
    if c == "open":
        p.append(BoxPanel("H", "Tower shelf", "Corner tower", (xs1 + T, T, d.tower_shelf_top - T, inner, yc - T, T),
                          "front edge"))
    elif c == "doors":
        g = 2
        p.append(BoxPanel("D", "Tower door", "Corner tower", (xs1 + g, yc, g, d.tower_w - 2 * g, T, cz - 2 * g),
                          "all edges; 2 cup bores 35, finger pocket 100 x 30 x 10 at the free edge"))
        for k in (1, 2):
            p.append(BoxPanel("H", "Tower shelf, adjustable", "Corner tower",
                              (xs1 + T + 1, T, T + k * (cz - T) / 3, inner - 2, yc - 2 * T, T), "front edge"))
    elif c == "drawers":
        g, n = 3, 3
        fh = (cz - (n + 1) * g) / n
        run = 12.7                              # runner installation width per side
        bw = inner - 2 * run
        depth = 350
        for k in range(n):
            z0 = g + k * (fh + g)
            p.append(BoxPanel("W", "Drawer front", "Corner tower", (xs1 + g, yc, z0, d.tower_w - 2 * g, T, fh),
                              "all edges; finger pocket 100 x 30 x 10 at the top"))
            hb = fh - 60                        # drawer box height
            zb = z0 + 25
            yb = yc - depth
            for x in (xs1 + T + run, xs1 + T + run + bw - T):
                p.append(BoxPanel("X", "Drawer side", "Corner tower", (x, yb, zb, T, depth, hb)))
            p.append(BoxPanel("Y", "Drawer back", "Corner tower", (xs1 + T + run + T, yb, zb, bw - 2 * T, T, hb)))
            p.append(BoxPanel("Z", "Drawer bottom", "Corner tower", (xs1 + T + run + T, yb + T, zb, bw - 2 * T, depth - T, T)))
    elif c == "liftlid":
        p.append(BoxPanel("J2", "Front, tower (fixed)", "Fronts and counter", (xs1, yc, 0, d.tower_w, T, cz)))
        p.append(BoxPanel("H", "Tower shelf, lift-out", "Corner tower",
                          (xs1 + T + 1, T, d.front_z - T, inner - 2, yc - 2 * T, T), "front edge"))
    elif c == "cubbies":
        for k in (1, 2):
            p.append(BoxPanel("H", "Tower shelf", "Corner tower", (xs1 + T, T, T + k * (cz - T) / 3, inner, yc - T, T),
                              "front edge"))
    # counter
    if c == "liftlid":
        p.append(BoxPanel("L", "Counter, bay", "Fronts and counter", (x0, yr, cz, xs1 - x0, yf - yr, T), "front edge, right end"))
        # the lid hinges on a fixed strip at the wall, as the bench lids do: a piano hinge needs a fixed leaf
        p.append(BoxPanel("U0", "Counter strip, tower (fixed)", "Fronts and counter", (xs1, 0, cz, d.tower_w, HINGE_STRIP, T),
                          "front edge"))
        p.append(BoxPanel("U", "Counter lid, tower", "Fronts and counter",
                          (xs1, HINGE_STRIP + LID_GAP, cz, d.tower_w, yf - HINGE_STRIP - LID_GAP, T),
                          "front edge round r 3; finger chamfer under the front edge"))
    else:
        p.append(BoxPanel("L", "Counter", "Fronts and counter", (x0, yr, cz, xt1 - x0, yf - yr, T), "front edge, right end"))
        p.append(BoxPanel("M", "Counter infill", "Fronts and counter", (xs1, 0, cz, d.tower_w, yr, T), "right end"))
    return p


def corner_hardware(d: Design) -> list[HardwareLine]:
    c = d.corner
    if c == "doors":
        return [HardwareLine("CH", "Door hinges", 2, cat.BLUM_CLIPTOP_110, "2 per door up to 900 high"),
                HardwareLine("CP", "Shelf supports", 8, cat.SHELF_PINS_5, "4 per shelf")]
    if c == "drawers":
        return [HardwareLine("CR", "Drawer runners", 3, cat.HETTICH_VOLLAUSZUG_350, "one pair per drawer")]
    if c == "liftlid":
        return [HardwareLine("CL", "Counter lid hinge", 1, cat.STANGENSCHARNIER_32x600, "cut to the tower width"),
                HardwareLine("CS", "Counter lid stay", 1, cat.LID_STAY_SOFTCLOSE, "rated for the lid")]
    return []


def bench_parts(d: Design) -> tuple[list[BoxPanel], list[BoxPanel]]:
    """The bench as panels on a timber frame (proposal, 2026-12-19).

    Frame of planed 44 x 44 spruce: a wall ledger fixed through the back blade into the wall, a front rail
    behind the bench front, cross rails at each joint between lids, posts under the rails at each joint
    (front and back), and two floor rails under the bottom. A fixed hinge strip at the back of the seat
    carries the lids' piano hinges, so the lids open clear of the back blade. Each lid rests on all four
    edges: the front rail, the cross rails (or the bench ends) and the hinge strip.
    Returns (panels from the board, battens)."""
    T, B = BOARD.thickness, BATTEN
    xb0, xb1 = d.bench_x
    bw = xb1 - xb0
    yf = MAIN_WALL_Y
    yc = yf - T
    seat = d.front_z - T                       # top of the frame and of the ends; the lids lie on it
    joints = [xb0 + k * bw / d.lids for k in range(1, d.lids)]
    p: list[BoxPanel] = []
    for x in (xb0, xb1 - T):
        p.append(BoxPanel("N", "Bench end", "Bench", (x, T, 0, T, yc - T, seat), "right end: all edges"))
    p.append(BoxPanel("Q", "Bench bottom", "Bench", (xb0 + T, T, B, bw - 2 * T, yc - T, T)))
    p.append(BoxPanel("K", "Front, bench", "Bench", (xb0, yc, 0, bw, T, seat), "top edge, right end"))
    p.append(BoxPanel("S", "Back blade", "Bench", (xb0, 0, d.blade_bottom, bw, T, d.counter_top - d.blade_bottom),
                      "top edge: the 869 line"))
    p.append(BoxPanel("HS", "Hinge strip (fixed)", "Bench", (xb0, T, seat, bw, HINGE_STRIP, T), "front edge"))
    lid_y0 = T + HINGE_STRIP + LID_GAP
    lid_w = (bw - (d.lids - 1) * LID_GAP) / d.lids
    for k in range(d.lids):
        p.append(BoxPanel("R", "Bench lid", "Bench", (xb0 + k * (lid_w + LID_GAP), lid_y0, seat, lid_w, yf - lid_y0, T),
                          SEAT_EDGE_NOTE))
    f: list[BoxPanel] = []
    run = bw - 2 * T
    f.append(BoxPanel("FL", "Wall ledger", "Bench frame", (xb0 + T, T, seat - B, run, B, B)))
    f.append(BoxPanel("FR", "Front rail", "Bench frame", (xb0 + T, yc - B, seat - B, run, B, B)))
    for y in (T, yc - B):
        f.append(BoxPanel("FB", "Floor rail", "Bench frame", (xb0 + T, y, 0, run, B, B)))
    for x in joints:
        f.append(BoxPanel("FX", "Cross rail", "Bench frame", (x - B / 2, T + B, seat - B, B, yc - T - 2 * B, B)))
        for y in (T, yc - B):
            f.append(BoxPanel("FP", "Post", "Bench frame", (x - B / 2, y, B + T, B, B, seat - 2 * B - T)))
    return p, f


def base_panels(d: Design) -> list[BoxPanel]:
    return corner_panels(d) + bench_parts(d)[0]


def base_design(d: Design):
    panels = base_panels(d)
    frame = bench_parts(d)[1]
    parts = parts_from_panels(panels, BOARD)
    bars = cut_linear([(b.code, b.dims[0]) for b in frame], BATTEN_STOCK)
    n_panels = len(panels)
    xb0, xb1 = d.bench_x
    n_ledger = math.ceil((xb1 - xb0) / 400) + 1
    hardware = [
        HardwareLine("BT", "Frame battens", len(bars), cat.KANTHOLZ_44x44_2500,
                     f"{len(frame)} pieces, {sum(b.dims[0] for b in frame) / 1000:.1f} m, cut from {len(bars)} lengths"),
        HardwareLine("BH", "Lid hinge", d.lids, cat.STANGENSCHARNIER_32x600, "one full-length hinge per lid, on the hinge strip"),
        HardwareLine("BS", "Lid stay", d.lids, cat.LID_STAY_SOFTCLOSE, "one per lid; rated for the lid (see checks)"),
        HardwareLine("BB", "Bumpers", 4 * d.lids, cat.BUMPERS, "4 under each lid, on the frame"),
        HardwareLine("BC", "Screws", 8 * n_panels + 6 * len(frame), cat.SPAX_SENK_4x50,
                     f"about 8 per panel and 6 per batten ({n_panels} panels, {len(frame)} battens)"),
        HardwareLine("BA", "Wall fixing", n_ledger + 4, cat.FISCHER_DUOXPAND_10x120_T,
                     f"{n_ledger} through the blade and the wall ledger (about every 400), 2 per corner carcass; "
                     "length after the test hole"),
    ] + corner_hardware(d)
    area = sum(2 * p.dims[0] * p.dims[1] for p in panels) / 1e6
    litres = area * OIL_COATS / OIL_COVERAGE
    hardware.append(HardwareLine("BF", "Finish", math.ceil(litres / 0.375), cat.OSMO_3032_375,
                                 f"{area:.1f} m2 (both faces) x {OIL_COATS} coats = {litres:.2f} l"))
    return panels, frame, bars, parts, hardware


def lid_geometry(d: Design) -> tuple[float, float, float]:
    """(lid width along the bench, lid depth, span from the hinge line to the front rail's centre)."""
    T = BOARD.thickness
    xb0, xb1 = d.bench_x
    lid_w = (xb1 - xb0 - (d.lids - 1) * LID_GAP) / d.lids
    depth = MAIN_WALL_Y - (T + HINGE_STRIP + LID_GAP)
    span = (MAIN_WALL_Y - T - BATTEN / 2) - (T + HINGE_STRIP)
    return lid_w, depth, span


def base_checks(d: Design):
    """A person on one lid (the lid spans front to back, across the face grain, from the hinge strip to the
    front rail), and the lid's weight for choosing the stay."""
    T = BOARD.thickness
    lid_w, depth, span = lid_geometry(d)
    lid = panel_point_load(BOARD, span, lid_w, d.person * 9.81, across_grain=True)
    mass = lid_w * depth * T * 1e-9 * BOARD.density
    torque = mass * 9.81 * depth / 2 / 1000      # Nm about the hinge, lid horizontal
    return lid, mass, torque


def lid_alternatives(d: Design) -> list[tuple[str, object]]:
    """For comparison: the lid without the frame, on the bench ends and dividers only (the first proposal)."""
    T = BOARD.thickness
    xb0, xb1 = d.bench_x
    lid_w, depth, _ = lid_geometry(d)
    return [("without the frame: on dividers only, along the grain",
             panel_point_load(BOARD, (xb1 - xb0 - T) / d.lids, depth, d.person * 9.81))]


def corner_options(d: Design) -> list[dict]:
    """All five corner options with what each costs (board by area at the sheet price, plus hardware)."""
    from dataclasses import replace
    sheet_area = BOARD.length * BOARD.width / 1e6
    per_m2 = (BOARD.product.price or 0) / sheet_area
    out = []
    for key, info in CORNERS.items():
        dd = replace(d, corner=key)
        panels = corner_panels(dd)
        area = sum(p.dims[0] * p.dims[1] for p in panels) / 1e6
        hw = sum(h.cost or 0 for h in corner_hardware(dd))
        out.append({"key": key, **info, "panels": len(panels), "area": round(area, 2),
                    "board": round(area * per_m2), "hardware": round(hw), "total": round(area * per_m2 + hw)})
    return out


# ---------------------------------------------------------------- real shapes and fittings (geometry first, 2026-12-22)
# The panels' cut sizes stay boxes (BoxPanel, the cut list); here they get their worked shape, and the fittings
# from the shopping list get bodies, so the model, the drawings and the clash check show what will be built.
# Joints and screws stay in the tables.
BEND_R = 10              # inner bend radius of the bracket, about one bar thickness (cold bent; the maker confirms)
SCREW_HOLE, ANCHOR_HOLE = 4.5, 10.5      # catalogue: arm 2 x 4.5, upstand 1 x 10.5
EDGE_R = 3               # round on the front top edge of the lids and the counter
GRIP = (15, 12)          # finger chamfer under a lid's front edge: depth (y) and height (z)
KNUCKLE, LEAF_W, LEAF_T = 5.0, 14.0, 1.0   # piano hinge 32 open: knuckle and the two leaves
STAY = (18, 140, 55)     # envelope of a soft-down lid stay, closed (x, y, z); to confirm with the product bought
CUP = (35, 12.5, 22.5)   # hinge cup: bore, depth, centre from the door's hinge edge (Blum 3 mm boring distance)
RUNNER = (12.7, 45)      # drawer runner: width per side and height
PIN = (5, 8)             # shelf pin: diameter and what stands out of the side
POCKET = (100, 30, 10)   # routed finger pocket (Griffmulde) in a door or drawer front: width, height, depth


def shelf_chamfer(d: Design) -> float:
    """The chamfer on the shelf's back underside edge that clears the bracket's bend (0 when the wall gap does)."""
    need = d.bar_stock.thickness + BEND_R - d.wall_gap + 2
    return float(max(0, math.ceil(need)))


def _arc(cy, cz, r, a0, a1, n=5):
    return [(cy + r * math.cos(math.radians(a)), cz + r * math.sin(math.radians(a)))
            for a in np.linspace(a0, a1, n)]


def bracket_profile(d: Design, foot: float) -> list[tuple[float, float]]:
    """The bracket's side view (y out of the wall, z up): the arm under the shelf and the upstand in the wall
    gap, bent with BEND_R inside."""
    t, ri = d.bar_stock.thickness, BEND_R
    ro = ri + t
    pts = [(d.arm, foot)] + _arc(ro, foot + ro, ro, 270, 180)
    pts += [(0, foot + d.upstand), (t, foot + d.upstand)]
    pts += _arc(t + ri, foot + t + ri, ri, 180, 270)
    pts += [(d.arm, foot + t)]
    return pts


def board_profile(y0, y1, z0, T, *, back_chamfer=0.0, front_round=0.0, grip=None):
    """A board's section (y, z) with its worked edges: a chamfer under the back edge (shelves, clear of the
    bracket's bend), a round on the front top edge, a finger chamfer under the front edge."""
    pts = [(y0 + back_chamfer, z0)] if back_chamfer else [(y0, z0)]
    if grip:
        pts += [(y1 - grip[0], z0), (y1, z0 + grip[1])]
    else:
        pts += [(y1, z0)]
    if front_round:
        pts += [(y1, z0 + T - front_round)] + _arc(y1 - front_round, z0 + T - front_round, front_round, 0, 90)[1:]
    else:
        pts += [(y1, z0 + T)]
    pts += [(y0, z0 + T)]
    if back_chamfer:
        pts += [(y0, z0 + back_chamfer)]
    return pts


def panel_items(m, d: Design, p: BoxPanel):
    """A base panel's body: its box, or its worked shape."""
    (x, y, z), (dx, dy, dz) = p.box[:3], p.box[3:]
    T = BOARD.thickness
    if p.code in ("R", "U"):
        return [m.profile("yz", board_profile(y, y + dy, z, T, front_round=EDGE_R, grip=GRIP), x, dx)]
    if p.code == "L":
        return [m.profile("yz", board_profile(y, y + dy, z, T, front_round=EDGE_R), x, dx)]
    if p.code == "D":
        cx = x + CUP[2]
        bores = [m.cylinder("y", (cx, y - 1, zc), CUP[0], CUP[1] + 1) for zc in door_hinge_zs(p)]
        # the finger pocket at the free edge (the hinges are on the left), near the top: a door without a handle
        pocket = m.box((x + dx - 30 - POCKET[1], y + dy - POCKET[2], z + dz - 60 - POCKET[0]), (POCKET[1], POCKET[2] + 1, POCKET[0]))
        return [m.subtract(m.box((x, y, z), (dx, dy, dz)), bores + [pocket])]
    if p.code == "W":
        pocket = m.box((x + (dx - POCKET[0]) / 2, y + dy - POCKET[2], z + dz - 15 - POCKET[1]), (POCKET[0], POCKET[2] + 1, POCKET[1]))
        return [m.subtract(m.box((x, y, z), (dx, dy, dz)), [pocket])]
    return [m.box((x, y, z), (dx, dy, dz))]


def door_hinge_zs(p: BoxPanel) -> list[float]:
    z, dz = p.box[2], p.box[5]
    return [z + 100, z + dz - 100]


def fittings(m, d: Design, panels: list[BoxPanel]):
    """Bodies for the fittings: piano hinges and stays of the lids, cup hinges and shelf pins (tower door),
    runners (drawers). Positions as proposed; the products' own sizes to confirm when bought."""
    T, B = BOARD.thickness, BATTEN
    fit = dict(part="bench")

    def piano(key, name, x0, length, y_hinge, z_top):
        items = [m.box((x0, y_hinge - KNUCKLE / 2 - LEAF_W, z_top), (length, LEAF_W, LEAF_T)),
                 m.box((x0, y_hinge + KNUCKLE / 2, z_top), (length, LEAF_W, LEAF_T)),
                 m.cylinder("x", (x0, y_hinge, z_top + KNUCKLE / 2), KNUCKLE, length)]
        m.element("IfcDiscreteAccessory", name, key, items, "fitting", tag=key.split("/", 1)[1].replace("/", "."),
                  product=cat.STANGENSCHARNIER_32x600, **fit)

    def stay(key, name, x0, y0, z_top):
        m.element("IfcDiscreteAccessory", name, key, [m.box((x0, y0, z_top - STAY[2]), STAY)], "fitting",
                  tag=key.split("/", 1)[1].replace("/", "."), product=cat.LID_STAY_SOFTCLOSE, **fit)

    lids = [p for p in panels if p.code == "R"]
    xb0, _ = d.bench_x
    seat = d.front_z - T
    xb1 = d.bench_x[1]
    joints = [xb0 + k * (xb1 - xb0) / d.lids for k in range(1, d.lids)]   # the frame's joints, where the posts are
    for k, p in enumerate(lids, 1):
        x, y = p.box[0], p.box[1]
        piano(f"hinge/R/{k}", f"Lid hinge R{k}", x + 5, p.box[3] - 10, y - LID_GAP / 2, seat + T)
        # the stay on the left of each lid: the bench end for the first, the back post of the joint for the rest
        sx = xb0 + T if k == 1 else joints[k - 2] + B / 2
        stay(f"stay/R/{k}", f"Lid stay R{k}", sx, T + 5, seat - B - 5)
    for p in panels:
        x, y, z, dx, dy, dz = p.box
        if p.code == "U":
            piano("hinge/U/1", "Counter lid hinge U1", x + 5, dx - 10, y - LID_GAP / 2, z + T)
            stay("stay/U/1", "Counter lid stay U1", NICHE_X0 + T, T + 5, z - 5)
        if p.code == "D":
            for k, zc in enumerate(door_hinge_zs(p), 1):
                cx = x + CUP[2]
                items = [m.cylinder("y", (cx, y, zc), CUP[0] - 1, CUP[1] - 0.5),          # the cup, in its bore
                         m.box((NICHE_X0 + T, y - 45, zc - 14), (cx - CUP[0] / 2 - NICHE_X0 - T, 44, 28))]  # arm and plate
                m.element("IfcDiscreteAccessory", f"Door hinge D{k}", f"cuphinge/D/{k}", items, "fitting",
                          tag=f"D.{k}", product=cat.BLUM_CLIPTOP_110, **fit)
        if p.code == "H" and "adjustable" in p.name:
            n = sum(1 for q in panels[:panels.index(p)] if q.code == "H") + 1
            for side, xs in (("l", x - 1), ("r", x + dx + 1 - PIN[1])):
                for j, yp in enumerate((y + 37, y + dy - 37), 1):
                    m.element("IfcMechanicalFastener", f"Shelf pin H{n}{side}{j}", f"pin/H/{n}/{side}{j}",
                              [m.cylinder("x", (xs, yp, z - PIN[0] / 2), PIN[0], PIN[1])], "fitting",
                              tag=f"H{n}.{side}{j}", product=cat.SHELF_PINS_5, **fit)
        if p.code == "X" and p.box[0] < NICHE_X0 + d.tower_w / 2:          # one runner pair per drawer (left side)
            n = sum(1 for q in panels[:panels.index(p)] if q.code == "X" and q.box[0] < NICHE_X0 + d.tower_w / 2) + 1
            zr = z + (dz - RUNNER[1]) / 2
            items = [m.box((NICHE_X0 + T, y, zr), (RUNNER[0], dy, RUNNER[1])),
                     m.box((NICHE_X0 + d.tower_w - T - RUNNER[0], y, zr), (RUNNER[0], dy, RUNNER[1]))]
            m.element("IfcDiscreteAccessory", f"Drawer runners W{n}", f"runner/W/{n}", items, "fitting",
                      tag=f"W{n}", product=cat.HETTICH_VOLLAUSZUG_350, **fit)


def lid_opening(d: Design) -> float:
    """How far a bench lid opens (degrees) before it leans on the back blade: the lid's section turned about the
    hinge's knuckle until a point of it reaches the blade's face."""
    T = BOARD.thickness
    seat = d.front_z - T
    y0 = T + HINGE_STRIP + LID_GAP
    pts = np.array(board_profile(y0, MAIN_WALL_Y, seat, T, front_round=EDGE_R, grip=GRIP))
    py, pz = y0 - LID_GAP / 2, seat + T + KNUCKLE / 2
    for a in range(1, 181):
        r = math.radians(a)
        y = py + (pts[:, 0] - py) * math.cos(r) - (pts[:, 1] - pz) * math.sin(r)
        z = pz + (pts[:, 0] - py) * math.sin(r) + (pts[:, 1] - pz) * math.cos(r)
        if ((y < T) & (z > d.blade_bottom) & (z < d.counter_top)).any():
            return float(a - 1)
    return 180.0


def clashes(ifc_path) -> list[dict]:
    """Parts that run into each other, by IfcClash on the model as written (its triangulated bodies, openings cut):
    intersections deeper than 0.5 mm, so parts that only touch (a shelf on its arm, a stay on its post) pass.
    Fasteners are left out: an anchor passes through its bracket's hole by design, with less clearance than the
    triangulated circles keep. The room (walls, floor) is not a part."""
    import logging

    import ifcclash.ifcclash as ic

    s = ic.ClashSettings()
    s.output = str(Path(ifc_path).with_suffix(".clash.json"))
    s.logger = logging.getLogger("ifcclash")
    c = ic.Clasher(s)
    parts = "IfcElement, ! IfcWall, ! IfcSlab, ! IfcOpeningElement, ! IfcMechanicalFastener"
    side = [{"file": str(ifc_path), "mode": "i", "selector": parts}]
    c.clash_sets = [{"name": "parts", "mode": "intersection", "tolerance": 0.0005, "check_all": True, "a": side, "b": side}]
    c.clash()
    return list(c.clash_sets[0].get("clashes", {}).values())


def fit_checks(d: Design, ifc_path) -> dict:
    """Do the parts fit: no two run into each other (IfcClash on the model as written); the shelf clears the
    bracket's bend; a finger gets under a lid; a lid opens far enough before it leans on the back blade."""
    from lab.workbench import row, table

    found = clashes(ifc_path)
    rows = [row(["Parts running into each other (IfcClash)", "none" if not found else f"{len(found)} pairs", "none",
                 not found], [], ok=not found)]
    for c in found[:12]:
        rows.append(row([f"  {c['a_name']} into {c['b_name']}", f"{c['type']}, {c['distance'] * 1000:.1f} mm", "", False],
                        [c["a_global_id"], c["b_global_id"]], ok=False))
    ch = shelf_chamfer(d)
    t = d.bar_stock.thickness
    rows.append(row(["Shelf clear of the bracket's bend (r " + f"{BEND_R:g} inside)",
                     f"chamfer {ch:g} × {ch:g} under the back edge" if ch else f"the {d.wall_gap:g} gap is enough",
                     f"wall gap ≥ {t + BEND_R:g}, or a chamfer", True], [], ok=True))
    rows.append(row(["Finger room under a lid (it sits flush on the front)", f"{GRIP[1]:g} high, {GRIP[0]:g} deep",
                     "about 12", GRIP[1] >= 12], [], ok=GRIP[1] >= 12))
    fronts = {"doors": "the tower door: a finger pocket at its free edge", "drawers": "each drawer front: a finger pocket at the top"}
    if d.corner in fronts:
        rows.append(row(["Fronts that open can be gripped", fronts[d.corner] + f", {POCKET[0]:g} × {POCKET[1]:g}, {POCKET[2]:g} deep",
                         "a grip on every front that opens", True], [], ok=True))
    a = lid_opening(d)
    rows.append(row(["Lid opens before it leans on the back blade", f"{a:g}°", "≥ 95° (the stay holds it)", a >= 95],
                     [], ok=a >= 95))
    t_ = table("fit-checks", "Fit and clearances", ["Check", "Found", "Needs", "OK"], rows)
    return t_


# ---------------------------------------------------------------- the wall (context)
def wall_boxes(d: Design) -> list[tuple[str, str, tuple, tuple]]:
    """(key, name, min corner, size) of the wall faces around the niche, as drawn, plus the floor."""
    x_ret = NICHE_X0 + d.niche_w
    x_win = x_ret + RETURN_W
    b = -WALL_T
    return [
        ("main", "Main wall", (0, b, 0), (STEP_X0, MAIN_WALL_Y - b, CEILING)),
        ("step", "Step", (STEP_X0, b, 0), (NICHE_X0 - STEP_X0, STEP_Y - b, CEILING)),
        ("niche", "Niche back wall", (NICHE_X0, b, 0), (d.niche_w, -b, CEILING)),
        ("return", "Return", (x_ret, b, 0), (RETURN_W, STEP_Y - b, CEILING)),
        ("window", "Window wall", (x_win, b, 0), (WALL_T, ROOM_Y - b, CEILING)),
    ]


def build_ifc(d: Design, parts, hardware, path: Path = IFC, base: list[BoxPanel] | None = None,
              frame: list[BoxPanel] | None = None) -> FurnitureModel:
    m = FurnitureModel("Kitchen niche", NS, "Shelves, bench and corner generated by projects/kitchen-niche/build.py; "
                       "walls and floor as context")
    populate(m, d, parts, base, frame)
    m.write(path)
    return m


def populate(m, d: Design, parts, base: list[BoxPanel] | None = None, frame: list[BoxPanel] | None = None):
    """Every element of the model, into `m`: a FurnitureModel (the IFC) or a ShapeRecorder (only the boxes,
    for the workbench's drag handles)."""
    m.material("board", "3-Schichtplatte Fichte", "wood", (0.86, 0.74, 0.55))
    m.material("steel", "Steel, black powder-coated", "steel", (0.12, 0.12, 0.13))
    m.material("anchor", "Nylon anchor", "plastic", (0.55, 0.55, 0.58))
    m.material("wall", "Wall (context, as drawn)", "plaster", (0.85, 0.84, 0.82), transparency=0.55)
    m.material("batten", "Spruce batten, planed", "wood", (0.93, 0.85, 0.68))
    m.material("fitting", "Steel, nickel-plated (fittings)", "steel", (0.66, 0.67, 0.69))
    m.group("shelves", "Shelves", "Sub-project 1: shelves 2 to 4 with brackets and anchors")
    m.group("bench", "Bench and corner", "Sub-project 2: tray bay, corner tower, counter, bench, back blade")
    m.group("wall", "Wall (context)", "The walls and floor around the niche, as drawn; not part of the build")
    for key, name, origin, size in wall_boxes(d):
        m.element("IfcWall", name, f"wall/{key}", [m.box(origin, size)], "wall", predefined="SOLIDWALL", part="wall")
    x_end = NICHE_X0 + d.niche_w + RETURN_W + WALL_T
    m.element("IfcSlab", "Floor", "wall/floor", [m.box((0, -WALL_T, -60), (x_end, ROOM_Y + WALL_T, 60))], "wall",
              predefined="FLOOR", part="wall")
    for i, p in enumerate(base or [], 1):
        same = sum(1 for q in (base or [])[:i] if q.code == p.code)
        m.element("IfcPlate", f"{p.name} {p.code}{same}", f"base/{p.code}/{same}", panel_items(m, d, p), "board",
                  predefined="SHEET", tag=f"{p.code}{same}", product=BOARD.product, part="bench")
    for i, b in enumerate(frame or [], 1):
        same = sum(1 for q in (frame or [])[:i] if q.code == b.code)
        m.element("IfcMember", f"{b.name} {b.code}{same}", f"frame/{b.code}/{same}", [m.box(b.box[:3], b.box[3:])],
                  "batten", predefined="POST" if b.code == "FP" else "MEMBER", tag=f"{b.code}{same}",
                  product=cat.KANTHOLZ_44x44_2500, part="bench")
    if base:
        fittings(m, d, base)
    shelf = parts[0]
    b, t = d.bar_stock.width, d.bar_stock.thickness
    ch = shelf_chamfer(d)
    for (ref, z), pos in zip(d.undersides.items(), shelf.positions):
        sx, sy, sz = pos
        m.element("IfcFurniture", f"Shelf {ref}", f"shelf/{ref}",
                  [m.profile("yz", board_profile(sy, sy + d.shelf_d, sz, BOARD.thickness, back_chamfer=ch), sx, d.shelf_l)],
                  "board", predefined="SHELF", tag=ref, product=BOARD.product, part="shelves")
        for i, bx in enumerate(bracket_xs(d), 1):
            x = NICHE_X0 + d.standoff + bx - b / 2
            foot = z - t                                  # arm underside
            holes = [m.cylinder("z", (x + b / 2, yh, foot - 1), SCREW_HOLE, t + 2) for yh in (40, d.arm - 40)]
            holes.append(m.cylinder("y", (x + b / 2, -1, foot + d.anchor_at), ANCHOR_HOLE, t + 2))
            items = [m.subtract(m.profile("yz", bracket_profile(d, foot), x, b), holes)]   # bent flat bar, drilled
            m.element("IfcDiscreteAccessory", f"Bracket {ref}.{i}", f"bracket/{ref}/{i}", items, "steel",
                      predefined="BRACKET", tag=f"B-{ref}.{i}", product=cat.BRACKET_L_30x10, part="shelves")
            m.element("IfcMechanicalFastener", f"Anchor {ref}.{i}", f"anchor/{ref}/{i}",
                      [m.cylinder_into_wall((x + b / 2, t, foot + d.anchor_at), ANCHOR[0], ANCHOR[1])], "anchor",
                      predefined="ANCHORBOLT", tag=f"A-{ref}.{i}", product=cat.FISCHER_DUOXPAND_10x120_T,
                      part="shelves")


def shop_sheet(d: Design, parts, hardware, layout, results) -> str:
    books, heavy, br_books, br_heavy, alt = results
    lines = shopping_lines({"board": layout}, hardware, cat.ZUSCHNITT_CUT)
    shop_table, totals = shopping_md(lines)
    total = sum(totals.values())
    xs = bracket_xs(d)
    abs_x = [NICHE_X0 + d.standoff + x for x in xs]
    S = []
    S.append("# Niche shelving: shelves, shop sheet\n")
    S.append("Generated by `projects/kitchen-niche/build.py`. Edit the script, not this file. "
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


BENCH_ASSUMPTIONS = [
    "The bench and corner follow the 13 Nov design (19 mm board, front line 450, counter and blade at 869). "
    "They are a proposal: the board for the base is open (oak veneer or birch plywood, open item 4) and is "
    "priced here as the shelf board, 3-Schichtplatte Fichte 19.",
    "The base stands straight on the floor; a recessed plinth is still open (open item 2) and would change "
    "every side and front panel.",
    "The return (150), the ceiling (3000) and the window wall are as drawn, not measured. The window wall is "
    "drawn plain: its recess and the radiator are not modelled.",
    "Lid stays: no listing with a reliable price; choose one rated for the lid's torque (see Checks).",
    "Carcass screws are counted at about 8 per panel; the joints (screws, dowels or Lamello) are not designed yet.",
    "Fittings are modelled at their proposed places with typical sizes (2026-12-22): a piano hinge on top at the "
    "back of each lid (knuckle on the joint to the hinge strip), a soft-down stay on the left of each lid (bench "
    "end or back post), cup hinges 22.5 from the door's edge and 100 from its ends, shelf pins 37 from the front "
    "and back, runners centred on the drawer sides. Check each against the product bought.",
    "The lids sit flush on the bench front, so the finger grip is a 15 x 12 chamfer under the lid's front edge "
    "(a grip routed underneath could not be reached). With the stay open the lid leans on the back blade at "
    "about 100 degrees.",
    "The lift-up counter (corner option 4) hinges on a fixed 60 mm strip at the wall, like the bench lids: a "
    "piano hinge needs a fixed leaf.",
    "The tower door and the drawer fronts (corner options 2 and 3) have no handles: each gets a routed finger "
    "pocket (Griffmulde) 100 x 30, 10 deep, in a 19 mm front; a knob or push-to-open would also do.",
]


def bench_sheet(d: Design, panels, frame, bars, parts, hardware, layout, base_res) -> str:
    lid, mass, torque = base_res
    lines = shopping_lines({"board": layout}, hardware, cat.ZUSCHNITT_CUT)
    shop_table, totals = shopping_md(lines)
    total = sum(totals.values())
    xb0, xb1 = d.bench_x
    lid_w, lid_d, span = lid_geometry(d)
    S = ["# Kitchen niche: bench and corner, shop sheet\n",
         "Generated by `projects/kitchen-niche/build.py`. Edit the script, not this file. Sizes in mm. "
         "Prices incl. VAT, looked up 2026-12-13 and 2026-12-19. **A proposal: the base is not decided.**\n",
         "## Assumptions to confirm before buying\n"]
    S += [f"{i}. {a}" for i, a in enumerate(BENCH_ASSUMPTIONS, 1)]
    S.append("\n## What it is\n")
    S.append(f"From left to right along the wall, all fronts in one plane with the main wall: the corner (tray bay "
             f"in the step, {mm(NICHE_X0 - STEP_X0)} wide, and the tower, {mm(d.tower_w)} wide) under the counter at "
             f"{mm(d.counter_top)}, then the bench ({mm(xb1 - xb0)} long, seat at {mm(d.front_z)}, {d.lids} lift-up "
             f"lids) on a timber frame, with the back blade behind it up to the same {mm(d.counter_top)} line.\n")
    S.append("## The corner: five options\n")
    S.append(f"Modelled here: **{CORNERS[d.corner]['title']}**. Not chosen yet; the others for comparison "
             "(board priced by area, at the shelf board's price):\n")
    S.append(md_table(["Option", "What", "Access", "Child safety", "Effort and tools", "Panels", "About EUR"],
                      [[("**" + o["title"] + "**") if o["key"] == d.corner else o["title"], o["what"], o["access"],
                        o["safety"], o["effort"], o["panels"], o["total"]] for o in corner_options(d)]))
    S.append("\n## The bench: frame and lids\n")
    S.append(f"The seat stands on a frame of planed spruce {BATTEN} × {BATTEN} (Kantholz): a wall ledger, fixed "
             f"through the back blade into the wall; a front rail behind the bench front; a cross rail and two posts "
             f"at each of the {d.lids - 1} joints between lids; two floor rails under the bottom. The bench ends and "
             "the front are screwed to it. "
             f"A fixed hinge strip ({HINGE_STRIP} deep) at the back of the seat carries the lids, so each lid "
             f"({mm(round(lid_w))} × {mm(round(lid_d))}) opens clear of the back blade and rests on all four edges: "
             "front rail, cross rails or ends, hinge strip.\n")
    S.append("Each lid works like this: a full-length piano hinge on the hinge strip; a soft-close lid stay on one "
             "side, so it lowers slowly and stays open at any angle; four bumpers on the frame under it; a finger "
             "grip routed under the front edge (no handle to catch on); a 3 mm gap all round.\n")
    S.append(md_table(["Frame piece", "Qty", "Length"],
                      [[n, q, mm(round(l))] for (n, l), q in sorted(
                          {(b.name, b.dims[0]): sum(1 for c in frame if c.name == b.name and c.dims[0] == b.dims[0])
                           for b in frame}.items())]))
    S.append(f"\nCut from {len(bars)} lengths of {BATTEN_STOCK}: "
             + "; ".join(" + ".join(mm(round(l)) for _, l in b.cuts) for b in bars) + ".\n")
    S.append("## Cut list (board)\n")
    S.append(md_table(CUT_HEADER, cut_rows(parts)))
    S.append("\nCSV: [bench-cutlist.csv](bench-cutlist.csv). Every size is derived from the model's boxes.\n")
    S.append("## Cutting plan\n")
    S.append(f"{len(layout.sheets)} sheets of {BOARD.product.spec}. Kerf {mm(layout.kerf)}, edge trim "
             f"{mm(layout.trim)}, {layout.cuts} cuts, waste {layout.waste:.0%}.\n")
    S.append("![Cutting diagram](bench-cutting.svg)\n")
    S.append("## Shopping list\n")
    S.append(shop_table)
    S.append(f"\n**Total about {total:.0f} EUR**: " + ", ".join(f"{v:.0f} {k}" for k, v in sorted(totals.items()))
             + ". Tools not included.\n")
    S.append("## Checks\n")
    S.append(md_table(["Case", "Span", "Deflection", "Limit", "Stress at 1.5 x load", "Limit", "OK"],
                      [[f"{d.person:g} kg on one lid, mid-span, on the frame", lid.span, f"{lid.deflection_mm} mm",
                        f"{lid.deflection_limit_mm} mm", f"{lid.stress_design} N/mm2", f"{lid.stress_limit} N/mm2",
                        "yes" if lid.ok else "**no**"]]
                      + [[f"for comparison: {name}", r.span, f"{r.deflection_mm} mm", f"{r.deflection_limit_mm} mm",
                          f"{r.stress_design} N/mm2", f"{r.stress_limit} N/mm2", "yes" if r.ok else "no"]
                         for name, r in lid_alternatives(d)]))
    S.append(f"\nOn the frame the lid spans front to back, across the face grain ({mm(round(span))} from the hinge "
             "line to the front rail), counted at a third of the board's stiffness and strength along the grain "
             "(typical for a 3-layer panel). Without the frame (the first proposal) the lid failed narrowly. "
             f"Each lid weighs about {mass:.1f} kg: held level it pulls about {torque:.1f} Nm about its hinge, which "
             "the lid stay must be rated for.\n")
    S.append("## Build steps\n")
    S += [f"{i}. {t}" for i, t in enumerate([
        "Drill the 6 mm test hole first (same as the shelves): it sets the anchor length for the wall fixings.",
        "Check the floor along the wall with a level; shim under the carcasses and floor rails rather than trimming.",
        "Sand and oil every panel before assembly (two coats), edges on show first.",
        "Corner: assemble the tray bay and the tower carcasses with their option's fittings; set them against the "
        "wall, level, and fix through their backs.",
        f"Bench frame: fix the back blade and the wall ledger through it into the wall, top of the ledger at "
        f"{mm(d.front_z - BOARD.thickness)}; lay the floor rails; stand the posts; fit the front rail and the cross rails, "
        "all tops in one plane (straightedge).",
        "Screw the bench bottom onto the floor rails, the ends and the bench front onto the frame.",
        "Fit the front panel of the corner: one plane with the bench front, top edges on the front line.",
        "Lay the counter; screw the hinge strip onto the ledger.",
        "Lids: rout the finger grip, screw the piano hinge to lid and hinge strip, fit the lid stay, stick the bumpers; "
        "test that each lid lowers slowly and holds open.",
    ], 1)]
    S.append("\n## Quality checks\n")
    S += ["- The front line level and in one plane over the whole run; the counter and the blade's top edge level "
          "with each other.",
          "- The frame's top in one plane: no lid rocks.",
          "- Each lid lowers slowly from fully open and stays open at any angle.",
          "- Stand on each lid once, mid-span: no creak, no visible give."]
    S.append("\n## Safety\n")
    S += ["- Lid stays are not optional: a lid must never drop on a child's hand.",
          "- Dust mask when sanding; check for cables and pipes before drilling.",
          "- Oily rags can self-ignite: dry them flat outdoors or keep them in water."]
    return "\n".join(S) + "\n"


def main():
    d = DECIDED
    parts, hardware = design(d)
    layout = nest(parts)
    results = checks(d)
    panels, frame, bars, bparts, bhardware = base_design(d)
    blayout = nest(bparts)
    bres = base_checks(d)
    SHOP.mkdir(exist_ok=True)
    write_cutlist_csv(parts, SHOP / "shelves-cutlist.csv")
    write_cutting_svg(layout, SHOP / "shelves-cutting.svg", "Niche shelving: shelves, cutting plan")
    (SHOP / "shelves.md").write_text(shop_sheet(d, parts, hardware, layout, results))
    write_cutlist_csv(bparts, SHOP / "bench-cutlist.csv")
    write_cutting_svg(blayout, SHOP / "bench-cutting.svg", "Kitchen niche: bench and corner, cutting plan")
    (SHOP / "bench.md").write_text(bench_sheet(d, panels, frame, bars, bparts, bhardware, blayout, bres))
    build_ifc(d, parts, hardware, base=panels, frame=frame)
    books, heavy, br_books, br_heavy, alt = results
    lid, mass, torque = bres
    print(f"shelf sag after creep: books {books.sag_long_mm} mm, heavy {heavy.sag_long_mm} mm "
          f"(limit {books.sag_limit_mm}); max bracket load {max(heavy.reactions_n) / 9.81:.1f} kg")
    print(f"bracket {d.bar_stock.width:g}x{d.bar_stock.thickness:g}: stress {br_heavy.stress_design} N/mm2, droop "
          f"{br_heavy.droop_front_mm} mm (heavy), {br_books.droop_front_mm} mm (books); ok={br_heavy.ok}")
    print(f"cutting: {len(layout.sheets)} sheet(s), {layout.cuts} cuts, waste {layout.waste:.0%}")
    print(f"bench: {len(panels)} panels, {len(frame)} battens ({len(bars)} lengths), {len(blayout.sheets)} sheets, waste {blayout.waste:.0%}; lid {lid.deflection_mm} mm "
          f"(limit {lid.deflection_limit_mm}), {lid.stress_design} of {lid.stress_limit} N/mm2, {mass:.1f} kg, "
          f"{torque:.1f} Nm; ok={lid.ok}")
    print(f"wrote {SHOP.relative_to(HERE.parent.parent)}/ and {IFC.relative_to(HERE.parent.parent)}")


# ---------------------------------------------------------------- workbench app (apps/workbench)
# The app reads WORKBENCH for the inputs form and calls workbench(values, out_dir) on every change.
# It never writes shop/ or models/: a build from the app goes to out_dir only.

def _p(key, label, group, unit="mm", step=1, lo=None, hi=None, note="", kind="number", choices=None, part="shelves"):
    return {"key": key, "label": label, "group": group, "unit": unit, "step": step, "min": lo, "max": hi,
            "note": note, "type": kind, "choices": choices, "default": getattr(DECIDED, key), "part": part}


PARTS = [
    {"id": "shelves", "title": "Shelves"},
    {"id": "bench", "title": "Bench and corner"},
    {"id": "wall", "title": "Wall (context)"},
]

WORKBENCH = {
    "title": "Kitchen niche",
    "summary": "The niche in two sub-projects, shelves and bench with the corner, with the wall as context: "
               "inputs, checks, cut lists, shopping lists, drawings and the IFC model from build.py.",
    "parts": PARTS,
    "params": [
        _p("niche_w", "Niche width", "Niche", lo=1200, hi=3000, note="checked on site"),
        _p("standoff", "Gap to each reveal", "Shelves", lo=0, hi=200),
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
        _p("counter_top", "Counter and blade top", "Lines", lo=700, hi=1000, note="the 869 line", part="bench"),
        _p("front_z", "Front line and seat", "Lines", lo=380, hi=520, note="the 450 line", part="bench"),
        _p("tower_w", "Corner tower width", "Corner", lo=250, hi=700, part="bench"),
        _p("tower_shelf_top", "Tower shelf top", "Corner", lo=100, hi=800, part="bench"),
        _p("bench_inset", "Bench short of the right reveal", "Bench", lo=0, hi=300, part="bench"),
        _p("lids", "Lids", "Bench", unit="", lo=1, hi=6, part="bench"),
        _p("blade_bottom", "Back blade from", "Bench", lo=200, hi=600, part="bench"),
        _p("person", "Person on a lid", "Bench", unit="kg", lo=0, hi=200, part="bench"),
        _p("corner", "Corner option", "Corner", unit="", kind="choice", choices=list(CORNERS), part="bench",
           note="five proposals; see the table Corner: five options"),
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
    if not d.front_z < d.counter_top:
        raise ValueError("The front line must be below the counter")
    if not d.tower_shelf_top < d.counter_top - 2 * BOARD.thickness:
        raise ValueError("The tower shelf must sit below the counter")
    if d.blade_bottom >= d.front_z - BOARD.thickness:
        raise ValueError("The back blade must start below the seat, behind the lids")
    if d.bench_x[1] - d.bench_x[0] < 400 * d.lids:
        raise ValueError("The bench is too short for that many lids (under 400 each)")
    if d.front_z - BOARD.thickness - 2 * BATTEN - BOARD.thickness < 150:
        raise ValueError("The seat is too low for the frame under it")
    if d.corner == "drawers" and d.tower_w - 2 * BOARD.thickness - 2 * 12.7 < 200:
        raise ValueError("The tower is too narrow for drawers")
    if d.s2 < d.counter_top + 300:
        raise ValueError("The lowest shelf must be at least 300 above the counter")
    return d


def _shop_table(tid: str, title: str, lines, ids_for: dict) -> tuple[dict, float]:
    from lab.workbench import row, table
    rows, total = [], 0.0
    for what, units, prod, note in lines:
        cost = None if prod.price is None else round(units * prod.price, 2)
        total += cost or 0
        rows.append(row([what, f"{units} × {prod.unit}", f"{prod.brand}: {prod.name}", prod.spec,
                         prod.supplier, prod.price, cost, prod.price_status, note], ids_for.get(what, []),
                        link=prod.url or None))
    return table(tid, title, ["Item", "Buy", "Product", "Ask for", "Where", "EUR/unit", "EUR", "Price", "Note"], rows,
                 link_col="Where"), total


def _layout_data(layout) -> list[dict]:
    """The cutting layout as data for the board diagram: each sheet with its pieces (mm)."""
    sh = layout.sheets[0].sheet
    return [{"pieces": [{"ref": pc.ref, "x": pc.x, "y": pc.y, "l": pc.length, "w": pc.width} for pc in sl.pieces]}
            for sl in layout.sheets], {"l": sh.length, "w": sh.width, "t": sh.thickness}


def _cost_categories(lines_s, lines_b) -> list[dict]:
    """The money by kind of thing, for the abstract cost breakdown."""
    def kind(what: str) -> str:
        if what in ("Sheet", "Cuts"):
            return "Board and cutting"
        if what == "Bracket":
            return "Steel brackets"
        if what == "Frame battens":
            return "Timber frame"
        if what == "Finish":
            return "Oil"
        return "Fittings and screws"
    out: dict[str, float] = {}
    for what, units, prod, _ in list(lines_s) + list(lines_b):
        if prod.price is not None:
            out[kind(what)] = out.get(kind(what), 0) + units * prod.price
    return [{"name": k, "eur": round(v)} for k, v in sorted(out.items(), key=lambda kv: -kv[1])]


def _help(d: Design, *, books, heavy, br_books, br_heavy, alt, lid, mass, torque, layout, blayout,
          shelf_cost: dict, bench_cost: dict, categories: list[dict], fit: dict | None = None) -> dict:
    """Explanations for the summary in the header, in plain words: a sentence for the tooltip, sections and a
    glossary ("words") for the modal, the numbers of this build, and the data of a concept storyboard
    (a few simple frames explaining the idea with a generic example; drawn by the workbench)."""
    bar = d.bar_stock
    load_kg = max(heavy.reactions_n) / 9.81
    lid_w, lid_d, span = lid_geometry(d)
    total = sum(shelf_cost.values()) + sum(bench_cost.values())
    status = {k: round(shelf_cost.get(k, 0) + bench_cost.get(k, 0)) for k in set(shelf_cost) | set(bench_cost)}
    checks_list = [
        ("Shelf sag, books", books.ok, f"{books.sag_long_mm} of {books.sag_limit_mm} mm"),
        ("Shelf sag, heavy row", heavy.ok, f"{heavy.sag_long_mm} of {heavy.sag_limit_mm} mm"),
        ("Shelf front drop, books", br_books.ok, f"{br_books.droop_front_mm} of 1.5 mm"),
        ("Shelf front drop, heavy row", br_heavy.ok, f"{br_heavy.droop_front_mm} of 1.5 mm"),
        ("Bracket steel, heavy row", br_heavy.stress_design <= br_heavy.stress_limit,
         f"{br_heavy.stress_design} of {br_heavy.stress_limit} N/mm²"),
        ("Lid bend, person", lid.ok, f"{lid.deflection_mm} of {lid.deflection_limit_mm} mm"),
    ]
    for r in (fit or {}).get("rows", []):
        if r["ok"] is not None and not str(r["cells"][0]).startswith("  "):
            checks_list.append((r["cells"][0], r["ok"], str(r["cells"][1])))
    n_fail = sum(1 for c in checks_list if not c[1])
    sheets = len(layout.sheets) + len(blayout.sheets)
    return {
        "checks": {
            "title": "Checks",
            "short": "Everything that could bend too much or break has been worked out with a simple calculation. "
                     "Green means every one of them is inside its limit.",
            "sections": [
                {"heading": "In one sentence",
                 "body": ["Before anything is built, each part that carries weight gets a quick calculation: how much "
                          "will it bend, how hard will the material work, and is that acceptable."]},
                {"heading": "How it works",
                 "body": ["A real part is complicated; the calculation replaces it with a simple picture, like a plank "
                          "lying on two supports. Then it puts the worst realistic weight on it: shelves full of "
                          "books, a heavy row of jars, a person standing on a lid.",
                          "Out come two numbers: how far the part bends, and how hard the material is working "
                          "(stress). Each is compared with a limit. The limits are about how things feel in use: a "
                          "shelf that sags visibly looks wrong long before it would break."]},
                {"heading": "Why it matters",
                 "body": ["The checks have already changed this design twice: the slim brackets from the shop were too "
                          "weak, so the brackets are thicker steel made to order; and the first bench lid bent too "
                          "much, so the bench got a timber frame. The rule: if a check fails, change the design, "
                          f"never the limit. Right now {n_fail} of {len(checks_list)} fail."]},
                {"heading": "Does it fit together",
                 "body": ["A second kind of check looks at the shapes, not the loads: no two parts may run into each "
                          "other (a screw in its hole is fine, a hinge cup needs its bore), the shelf must clear the "
                          "bracket's bend, a finger must get under a lid, and a lid must open far enough before it "
                          "leans on the back blade. These are in the table Fit and clearances."]},
            ],
            "words": [["Load", "the weight a part has to carry"],
                      ["Bend (deflection)", "how far a part moves down under the load, in mm"],
                      ["Stress", "how hard the material is working inside, compared with what it can take"],
                      ["Limit", "the most we accept: for bending, the point where you would notice it"],
                      ["Sag after creep", "wood under a constant load keeps bending slowly for months; the check "
                                          "adds that"]],
            "rows": [[n, v, ok] for n, ok, v in checks_list],
            "diagram": {"kind": "concept-checks", "n": len(checks_list), "n_fail": n_fail,
                        "caption": "How every check works, in five steps."},
        },
        "bracket-droop": {
            "title": "Shelf front drop",
            "short": f"How far the front edge of a shelf sinks when it is fully loaded, because the steel under it "
                     f"bends a little. Engineers call it droop. We allow up to 1.5 mm.",
            "sections": [
                {"heading": "In one sentence",
                 "body": ["Steel looks rigid, but a thin steel bar bends a little under weight; the shelf on top of it "
                          "then tips forward, and its front edge sinks. That small sink is the droop."]},
                {"heading": "How it works",
                 "body": [f"Each shelf lies on six L-shaped steel supports (brackets). One leg is fixed to the wall, the "
                          f"other runs under the shelf. Load the shelf ({d.heavy:g} kg per metre in the heavy case, "
                          f"about {load_kg:.0f} kg on the busiest bracket) and the leg under the shelf bends down like a "
                          "diving board, while the leg on the wall turns a little about its lower end. Both make the "
                          "shelf tip forward.",
                          "The thickness of the steel matters most: a bar twice as thick is about eight times as "
                          "stiff, because stiffness grows with the thickness cubed."]},
                {"heading": "Why it matters",
                 "body": ["Under about 1.5 mm nobody sees it and round things don't roll off. This check chose the "
                          f"brackets: bars of {mm(bar.width)} × {mm(bar.thickness)} mm drop "
                          f"{br_heavy.droop_front_mm} mm with the heavy row; thinner ones would drop "
                          + ", ".join(f"{n.split(',')[0]}: {r.droop_front_mm} mm" for n, r in alt)
                          + " (even with lighter books)."]},
            ],
            "words": [["Bracket", "the L-shaped steel support under a shelf, fixed to the wall"],
                      ["Droop", "how far the shelf's front edge sinks when loaded"],
                      ["Flat bar 30 × 10", "a steel strip 30 mm wide and 10 mm thick; ours is bent into an L"],
                      ["Anchor", "the plug and screw that hold the bracket in the wall"],
                      ["Cantilever", "something held at one end only, like a diving board: the bracket's arm"]],
            "rows": [["Weight on the busiest bracket", f"{load_kg:.1f} kg", None],
                     ["Front drop, heavy row", f"{br_heavy.droop_front_mm} mm (limit 1.5)", br_heavy.ok],
                     ["Steel working at", f"{round(100 * br_heavy.stress_design / br_heavy.stress_limit)} % of what it can take",
                      br_heavy.stress_design <= br_heavy.stress_limit]],
            "diagram": {"kind": "concept-droop", "droop": br_heavy.droop_front_mm, "limit": 1.5,
                        "caption": "What droop is, in five frames."},
        },
        "lid": {
            "title": "Lid bend under a person",
            "short": f"How much a bench lid bends when someone ({d.person:g} kg) stands on its middle. It must stay "
                     "small enough not to feel springy.",
            "sections": [
                {"heading": "In one sentence",
                 "body": ["A board bends when you stand on it, more when the gap under it is wider; the bench lids are "
                          "built so the bend stays too small to feel."]},
                {"heading": "How it works",
                 "body": [f"A lid is a 19 mm board, {mm(round(lid_w))} × {mm(round(lid_d))} mm. What matters is the "
                          "span: the free distance between the things holding it up. Double the span and the bend "
                          "grows about eight times. Under each lid there is a timber frame, so the lid is held on all "
                          f"four edges and the span is short ({mm(round(span))} mm, back to front).",
                          "Wood is stronger along its grain (the lines you see on the surface) than across it. This "
                          "board spans across its grain, so the check counts only a third of its strength."]},
                {"heading": "Why it matters",
                 "body": ["A child will climb on the bench and an adult will kneel on it to reach the shelves. Without "
                          "the frame the lid bent too much; with it, it bends "
                          f"{lid.deflection_mm} mm where {lid.deflection_limit_mm} mm would be acceptable."]},
            ],
            "words": [["Span", "the free distance between supports"],
                      ["Deflection", "the engineer's word for bend: how far the middle goes down"],
                      ["Grain", "the direction of the wood fibres; wood is stiffest along it"],
                      ["Span / 300", "the usual limit for floors and seats: a 300 mm span may bend 1 mm"],
                      ["Lid stay", "the hinge-arm that holds the lid open and lowers it slowly"]],
            "rows": [["Span under the lid", f"{mm(round(span))} mm", None],
                     ["Bend", f"{lid.deflection_mm} mm (limit {lid.deflection_limit_mm})", lid.ok],
                     ["Lid weight", f"{mass:.1f} kg", None]],
            "diagram": {"kind": "concept-lid", "deflection": lid.deflection_mm, "limit": lid.deflection_limit_mm,
                        "caption": "Why a board bends, and how the frame helps."},
        },
        "cost": {
            "title": "Cost",
            "short": "What everything costs to buy, worked out from the model: every part becomes a quantity, "
                     "rounded up to what shops sell, times a shop price.",
            "sections": [
                {"heading": "In one sentence",
                 "body": ["The model knows every part; each part becomes something you can buy, and each purchase gets "
                          "a price from a German shop."]},
                {"heading": "How it works",
                 "body": ["First, quantities: shelves and panels become sheets of board (from the cutting plan), "
                          "brackets and anchors are counted, screws are estimated per panel, oil comes from the "
                          "surface area. Then shop units: you can't buy 72 screws, only a pack of 100; you can't buy "
                          "half a sheet. Everything is rounded up. Then price: each unit times its price, with VAT.",
                          "Not every price is equally sure. Listed means read off a shop's page. Estimate means our "
                          "best guess. Quote needed means it's made to order and a maker has to name a price."]},
                {"heading": "Why it matters",
                 "body": [f"About {total:.0f} EUR in all. The soft spots are the quotes and estimates "
                          f"({status.get('quote needed', 0) + status.get('estimate', 0)} EUR together): the brackets "
                          "most of all. Change an input and the cost follows."]},
            ],
            "words": [["Listed", "a price read off a shop page on the date given"],
                      ["Estimate", "our guess where no reliable listing was found"],
                      ["Quote needed", "made to order: ask a maker for a price"],
                      ["Zuschnitt", "the store's panel-saw service that cuts your board to size"]],
            "rows": [[c["name"], f"{c['eur']} EUR", None] for c in categories] + [["Total", f"about {total:.0f} EUR", None]],
            "diagram": {"kind": "concept-cost", "categories": categories, "status": status, "total": round(total),
                        "caption": "How the cost is calculated, in five steps."},
        },
        "board": {
            "title": "Board sheets",
            "short": f"How many big sheets of board to buy ({sheets} here), and how the parts are arranged on them so "
                     "the store's saw can cut them quickly.",
            "sections": [
                {"heading": "In one sentence",
                 "body": ["All the wooden parts are cut from whole sheets of 2500 × 1250 mm; the cutting plan fits them "
                          "on as few sheets as possible, in an order a panel saw can follow."]},
                {"heading": "How it works",
                 "body": ["The method copies how the store cuts. Sort the parts, widest first. Saw a long strip off the "
                          "sheet, as wide as the widest part (a rip cut, along the grain). Cut that strip across into "
                          "parts (crosscuts). Each next part goes into the first strip where it still fits; if none, "
                          "a new strip; if the sheet is full, a new sheet.",
                          "Parts are never turned, because the grain has to run along each part's length for "
                          "strength. This is a simple rule (first fit), not a perfect optimisation: a computer could "
                          "sometimes squeeze out a little more, but the saw sequence would be harder to follow."]},
                {"heading": "Why it matters",
                 "body": [f"Sheets are the biggest listed cost. Here: shelves {len(layout.sheets)} sheet "
                          f"({layout.waste:.0%} left over), bench and corner {len(blayout.sheets)} sheets "
                          f"({blayout.waste:.0%} left over). The leftovers are kept for test pieces or small parts."]},
            ],
            "words": [["Sheet", "a big board as the shop sells it: 2500 × 1250 × 19 mm"],
                      ["Rip cut", "a saw cut along the length of the sheet"],
                      ["Crosscut", "a saw cut across a strip"],
                      ["Kerf", "the width the saw blade eats: 4 mm per cut"],
                      ["Offcut, waste", "what is left over, as a share of the sheet"]],
            "rows": [["Shelves", f"{len(layout.sheets)} sheet, {layout.waste:.0%} left over", None],
                     ["Bench and corner", f"{len(blayout.sheets)} sheets, {blayout.waste:.0%} left over", None]],
            "diagram": {"kind": "concept-nesting", "sheets": sheets,
                        "caption": "How the parts are placed on a sheet, in five steps."},
        },
    }


# what you grab in a view to change an input; a key ending in "/" takes every element under it
GRIPS = {
    "s2": ["shelf/S2", "bracket/S2/", "anchor/S2/"],
    "s3": ["shelf/S3", "bracket/S3/", "anchor/S3/"],
    "s4": ["shelf/S4", "bracket/S4/", "anchor/S4/"],
    "shelf_d": ["shelf/"],
    "counter_top": ["base/L/", "base/M/"],
    "front_z": ["base/R/", "base/HS/"],
    "tower_w": ["base/E/"],
    "tower_shelf_top": ["base/H/"],
    "bench_inset": ["base/N/2"],
    "blade_bottom": ["base/S/"],
    "arm": ["bracket/"],                                         # across, in a section (the height is S2 to S4)
    "end_inset": ["bracket/S2/1", "bracket/S3/1", "bracket/S4/1"],   # the first bracket of each shelf, along it
}


def _boxes_of(values: dict) -> dict:
    """Each element's boxes for these inputs, without writing an IFC (for the drag handles)."""
    d = _design_from(values)
    parts, _ = design(d)
    panels, frame, *_ = base_design(d)
    rec = ShapeRecorder()
    populate(rec, d, parts, panels, frame)
    return rec.shapes


def values_in_full(values: dict) -> dict:
    return {p["key"]: values.get(p["key"], p["default"]) for p in WORKBENCH["params"]}


def workbench(values: dict, out_dir: Path) -> dict:
    """Build the design from the app's values; the IFC goes to out_dir. Returns the views as data."""
    from lab.furniture.outputs import cutting_svg, shopping_lines
    from lab.workbench import handles, row, stat, table

    d = _design_from(values)
    parts, hardware = design(d)
    layout = nest(parts)
    books, heavy, br_books, br_heavy, alt = checks(d)
    panels, frame, bars, bparts, bhardware = base_design(d)
    blayout = nest(bparts)
    lid, mass, torque = base_checks(d)
    model = build_ifc(d, parts, hardware, out_dir / "kitchen-niche.ifc", base=panels, frame=frame)
    els = model.elements
    by = lambda prefix: [e["guid"] for e in els if e["key"].startswith(prefix)]   # noqa: E731
    shelf = {r: by(f"shelf/{r}") for r in d.undersides}
    row_of = {r: by(f"shelf/{r}") + by(f"bracket/{r}/") + by(f"anchor/{r}/") for r in d.undersides}
    shelves, brackets, anchors = by("shelf/"), by("bracket/"), by("anchor/")
    base_all = by("base/")
    lids_ids = by("base/R/")

    # shelves
    cut = table("cutlist", "Shelves: cut list", CUT_HEADER, [row(r, shelves) for r in cut_rows(parts)])
    shop, total = _shop_table("shopping", "Shelves: shopping list",
                              shopping_lines({"board": layout}, hardware, cat.ZUSCHNITT_CUT),
                              {"Sheet": shelves, "Cuts": shelves, "Bracket": brackets, "Anchor": anchors,
                               "Screw, bracket to shelf": brackets, "Finish": shelves})
    xs = bracket_xs(d)
    pos = table("positions", "Shelves: positions",
                ["Shelf", "Underside", "Arm underside", "Anchor hole", "Top of upstand"],
                [row([r, z, z - d.bar_stock.thickness, z - d.bar_stock.thickness + d.anchor_at,
                      z - d.bar_stock.thickness + d.upstand], row_of[r]) for r, z in d.undersides.items()])
    # bench and corner
    bcut = table("bench-cutlist", "Bench: cut list", CUT_HEADER,
                 [row(r, by(f"base/{r[0]}/")) for r in cut_rows(bparts)])
    bshop, btotal = _shop_table("bench-shopping", "Bench: shopping list",
                                shopping_lines({"board": blayout}, bhardware, cat.ZUSCHNITT_CUT),
                                {"Sheet": base_all, "Cuts": base_all, "Lid hinge": lids_ids + by("base/HS/"),
                                 "Lid stay": lids_ids, "Bumpers": lids_ids, "Screws": base_all + by("frame/"),
                                 "Frame battens": by("frame/"),
                                 "Wall fixing": by("base/S/") + by("frame/FL/") + by("base/F/") + by("base/B/"),
                                 "Door hinges": by("base/D/"), "Shelf supports": by("base/H/"),
                                 "Drawer runners": by("base/X/"), "Counter lid hinge": by("base/U/"),
                                 "Counter lid stay": by("base/U/"), "Finish": base_all})
    units = {}
    for p_ in panels + frame:
        units.setdefault(p_.unit, []).append(p_)
    pid = lambda p_: by(f"{'frame' if p_.code.startswith('F') and p_.unit == 'Bench frame' else 'base'}/{p_.code}/")  # noqa: E731
    bunits = table("bench-units", "Bench: carcasses",
                   ["Unit", "Panels", "From x", "To x", "Height", "Front at y"],
                   [row([u, len(ps), min(p.box[0] for p in ps), max(p.box[0] + p.box[3] for p in ps),
                         max(p.box[2] + p.box[5] for p in ps), MAIN_WALL_Y],
                        sorted({g for p in ps for g in pid(p)})) for u, ps in units.items()])
    framet = table("bench-frame", "Bench: frame",
                   ["Piece", "Qty", "Length", "Section"],
                   [row([n, sum(1 for c in frame if c.name == n and round(c.dims[0]) == round(ln)), round(ln),
                         f"{BATTEN} × {BATTEN}"], [g for c in frame if c.name == n for g in pid(c)])
                    for n, ln in sorted({(b.name, round(b.dims[0])) for b in frame})])
    corner_ids = [g for p_ in corner_panels(d) for g in by(f"base/{p_.code}/")]
    cornert = table("corner-options", "Corner: five options",
                    ["Option", "What", "Access", "Child safety", "Effort and tools", "Panels", "Board m2",
                     "Board EUR", "Fittings EUR", "About EUR"],
                    [row([o["title"] + ("  (modelled)" if o["key"] == d.corner else ""), o["what"], o["access"],
                          o["safety"], o["effort"], o["panels"], o["area"], o["board"], o["hardware"], o["total"]],
                         sorted(set(corner_ids)) if o["key"] == d.corner else []) for o in corner_options(d)])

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
    lid_checks = table("lid-checks", "Bench lid",
                       ["Case", "Span", "Deflection", "Limit", "Stress at 1.5 x load", "Limit", "Lid weight",
                        "Torque on the stay", "OK"],
                       [row([f"{d.person:g} kg mid-span, on the frame (across the grain)", lid.span, lid.deflection_mm, lid.deflection_limit_mm,
                             lid.stress_design, lid.stress_limit, round(mass, 1), round(torque, 1), lid.ok],
                            lids_ids, ok=lid.ok)]
                      + [row([f"{name} (for comparison)", r.span, r.deflection_mm, r.deflection_limit_mm,
                              r.stress_design, r.stress_limit, None, None, r.ok], [], ok=None)
                         for name, r in lid_alternatives(d)])
    for t, u in [(shelf_checks, ["", "mm", "mm", "mm", "", ""]),
                 (bracket_checks, ["", "N/mm2", "N/mm2", "mm", "N", "N", "N/mm2", ""]),
                 (lid_checks, ["", "mm", "mm", "mm", "N/mm2", "N/mm2", "kg", "Nm", ""])]:
        t["units"] = u

    piece_ids = {"S": [shelf[r][0] for r in d.undersides]}
    bpiece_ids = {code: by(f"base/{code}/") for code in {p.code for p in panels}}
    xb0, xb1 = d.bench_x
    cut_a = NICHE_X0 + d.standoff + xs[0]
    in_bench = [NICHE_X0 + d.standoff + x for x in xs if xb0 + 200 < NICHE_X0 + d.standoff + x < xb1 - 200]
    cut_b = in_bench[len(in_bench) // 2] if in_bench else (xb0 + xb1) / 2
    # elevation and sections cut from the model as written (lab.workbench.cut): every shaped edge, hole and
    # fitting shows; the room is drawn but Fit frames the build
    from lab.workbench.cut import View, draw, meshes
    import ifcopenshell
    ms = meshes(ifcopenshell.open(str(out_dir / "kitchen-niche.ifc")))
    room = {e["guid"] for e in els if e["key"].startswith("wall/")}
    W = lambda x, y, z: (x / 1000, -y / 1000, z / 1000)          # noqa: E731  project mm to IFC world m
    xr = NICHE_X0 + d.standoff + d.shelf_l + 40
    levels = [(W(xr, 0, z), f"{r}") for r, z in d.undersides.items()]
    xb0, xb1 = d.bench_x
    xn1 = NICHE_X0 + d.niche_w
    chain = lambda pts: [(pts[i], pts[i + 1], 0.0) for i in range(len(pts) - 1)]   # noqa: E731
    xd = xr + 120
    edims = [(W(NICHE_X0, 0, d.s4 + 260), W(xn1, 0, d.s4 + 260), 0.0)]               # between the reveals
    edims += chain([W(xd, 0, z) for z in (0, d.s2, d.s3, d.s4)])                     # shelf undersides
    edims += chain([W(x, 0, -160) for x in (STEP_X0, NICHE_X0, NICHE_X0 + d.tower_w, xb1, xn1)])
    edims += chain([W(STEP_X0 - 120, 0, z) for z in (0, d.front_z, d.counter_top)])  # the 450 and 869 lines
    elev = View("elevation", "Front elevation, looking at the niche's back wall", (1, 0, 0), (0, 0, 1),
                axes="xz", labels=levels, dims=edims, context=room)

    def sec(vid, title, x):
        y0 = d.wall_gap
        dims = chain([W(x, y, d.s4 + 120) for y in (0, y0, y0 + d.shelf_d)])               # wall gap, shelf depth
        dims += [(W(x, 0, d.s2 - 200), W(x, d.arm, d.s2 - 200), 0.0)]                        # bracket arm
        dims += [(W(x, 0, -160), W(x, MAIN_WALL_Y, -160), 0.0)]                              # bench and counter depth
        dims += chain([W(x, MAIN_WALL_Y + 120, z) for z in (0, d.front_z, d.counter_top)])
        return View(vid, title, (0, -1, 0), (0, 0, 1), cut=x / 1000, axes="yz", context=room, dims=dims,
                    labels=[(W(x, d.shelf_d + d.wall_gap + 40, z), r) for r, z in d.undersides.items()])
    plan = View("plan", "Plan at 600, looking down", (1, 0, 0), (0, 1, 0), cut=-0.6, context=room)
    drawings = [
        {"id": "elevation", "title": "Elevation", "axes": "xz", "svg": draw(ms, elev)},
        {"id": "section", "title": "Section A–A", "axes": "yz",
         "svg": draw(ms, sec("section", f"Section A–A through the tower and the first bracket (x = {mm(round(cut_a))})", cut_a))},
        {"id": "section-b", "title": "Section B–B", "axes": "yz",
         "svg": draw(ms, sec("section-b", f"Section B–B through the bench and a bracket (x = {mm(round(cut_b))})", cut_b))},
        {"id": "plan", "title": "Plan", "svg": draw(ms, plan)},
        {"id": "cutting", "title": "Shelves: cutting plan",
         "svg": cutting_svg(layout, "Shelves: cutting plan", piece_ids=piece_ids, app=True)},
        {"id": "bench-cutting", "title": "Bench: cutting plan",
         "svg": cutting_svg(blayout, "Bench and corner: cutting plan", piece_ids=bpiece_ids, app=True)},
    ]
    fit = fit_checks(d, out_dir / "kitchen-niche.ifc")
    fit_ok = all(r["ok"] is not False for r in fit["rows"])
    ok_all = books.ok and heavy.ok and br_books.ok and br_heavy.ok and lid.ok and fit_ok
    summary = [
        stat("Checks", text="all pass" if ok_all else "a check fails", ok=ok_all, help="checks"),
        stat("Shelf front drop", br_heavy.droop_front_mm, "mm", of=1.5, ok=br_heavy.ok, help="bracket-droop"),
        stat("Lid bend, person", lid.deflection_mm, "mm", of=lid.deflection_limit_mm, ok=lid.ok, help="lid"),
        stat("Cost", round(total + btotal), "EUR", approx=True, help="cost"),
        stat("Board sheets", len(layout.sheets) + len(blayout.sheets), help="board"),
    ]
    lines_s = shopping_lines({"board": layout}, hardware, cat.ZUSCHNITT_CUT)
    lines_b = shopping_lines({"board": blayout}, bhardware, cat.ZUSCHNITT_CUT)
    _, shelf_cost = shopping_md(lines_s)
    _, bench_cost = shopping_md(lines_b)
    help_ = _help(d, books=books, heavy=heavy, br_books=br_books, br_heavy=br_heavy, alt=alt, lid=lid, mass=mass,
                  torque=torque, layout=layout, blayout=blayout, shelf_cost=shelf_cost, bench_cost=bench_cost,
                  categories=_cost_categories(lines_s, lines_b), fit=fit)
    # drag handles: the elements you grab to change an input in the views (lab.workbench.handles)
    edit = handles(_boxes_of, values_in_full(values), GRIPS, {e["key"]: e["guid"] for e in els},
                   WORKBENCH["params"])
    return {"elements": els, "parts": PARTS, "handles": edit,
            "tables": [cut, shop, pos, cornert, bcut, framet, bshop, bunits], "checks": [fit, shelf_checks, bracket_checks, lid_checks],
            "drawings": drawings, "summary": summary, "help": help_, "notes": ASSUMPTIONS + BENCH_ASSUMPTIONS,
            "model": "kitchen-niche.ifc"}


if __name__ == "__main__":
    main()

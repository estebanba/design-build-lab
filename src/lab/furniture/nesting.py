"""Cutting layout: guillotine strip packing, the way a Baumarkt panel saw (Zuschnitt) works.

The sheet is first trimmed along one long edge, then ripped into strips along the grain (the
sheet's length), then each strip is crosscut into parts. Parts keep their grain along the sheet's
length; they are never rotated. First-fit decreasing: not optimal, but easy to follow at the saw.
"""

from dataclasses import dataclass, field

from .model import Part, Sheet


@dataclass
class Piece:
    ref: str
    x: float          # along the sheet length
    y: float          # across the sheet width
    length: float
    width: float


@dataclass
class Strip:
    y: float
    width: float
    used: float = 0.0                  # length used, incl. kerfs
    pieces: list[Piece] = field(default_factory=list)


@dataclass
class SheetLayout:
    sheet: Sheet
    strips: list[Strip] = field(default_factory=list)

    @property
    def pieces(self) -> list[Piece]:
        return [p for s in self.strips for p in s.pieces]


@dataclass
class Layout:
    sheets: list[SheetLayout]
    kerf: float
    trim: float
    cuts: int
    waste: float                       # fraction of the bought sheet area
    offcuts: list[tuple[float, float]] # (length, width) of leftovers at least min_offcut long; strips >= 40 wide


def nest(parts: list[Part], kerf: float = 4.0, trim: float = 5.0, min_offcut: float = 150.0) -> Layout:
    if not parts:
        raise ValueError("no parts")
    sheet = parts[0].sheet
    if any(p.sheet is not sheet for p in parts):
        raise ValueError("nest() takes parts of one sheet material at a time")
    todo = sorted(((p.ref, p.length, p.width) for p in parts for _ in range(p.qty)),
                  key=lambda r: (-r[2], -r[1]))
    usable_w = sheet.width - trim
    usable_l = sheet.length - trim
    layouts: list[SheetLayout] = []

    for ref, L, W in todo:
        if L > usable_l or W > usable_w:
            raise ValueError(f"part {ref} ({L} x {W}) doesn't fit the sheet ({sheet.length} x {sheet.width})")
        placed = False
        for sl in layouts:
            for st in sl.strips:
                if W <= st.width and st.used + L <= usable_l:
                    st.pieces.append(Piece(ref, trim + st.used, st.y, L, W))
                    st.used += L + kerf
                    placed = True
                    break
            if placed:
                break
            top = sl.strips[-1].y + sl.strips[-1].width + kerf
            if top + W <= sheet.width:
                st = Strip(top, W)
                st.pieces.append(Piece(ref, trim, top, L, W))
                st.used = L + kerf
                sl.strips.append(st)
                placed = True
                break
        if not placed:
            sl = SheetLayout(sheet)
            st = Strip(trim, W, L + kerf, [Piece(ref, trim, trim, L, W)])
            sl.strips.append(st)
            layouts.append(sl)

    cuts, offcuts, used_area = 0, [], 0.0
    for sl in layouts:
        cuts += 2                                   # trim the long and the short factory edge
        for st in sl.strips:
            if st.y + st.width < sheet.width - 1:
                cuts += 1                           # the rip that frees this strip
            for p in st.pieces:
                used_area += p.length * p.width
                if p.x + p.length < sheet.length - 1:
                    cuts += 1                       # crosscut at the piece's end
            rest = sheet.length - trim - st.used
            if rest >= min_offcut:
                offcuts.append((round(rest), round(st.width)))
        top = sl.strips[-1].y + sl.strips[-1].width + kerf
        if sheet.width - top >= 40:
            offcuts.append((sheet.length, round(sheet.width - top)))
    waste = 1 - used_area / (len(layouts) * sheet.length * sheet.width)
    return Layout(layouts, kerf, trim, cuts, round(waste, 3), offcuts)


@dataclass
class Bar:
    stock: float
    cuts: list[tuple[str, float]] = field(default_factory=list)

    @property
    def used(self) -> float:
        return sum(length for _, length in self.cuts)


def cut_linear(pieces: list[tuple[str, float]], stock: float, kerf: float = 4.0) -> list[Bar]:
    """Battens and rails: first-fit decreasing on stock lengths, with a saw kerf per cut."""
    bars: list[Bar] = []
    for ref, length in sorted(pieces, key=lambda p: -p[1]):
        if length > stock:
            raise ValueError(f"{ref} ({length}) is longer than the stock ({stock})")
        for b in bars:
            if b.used + len(b.cuts) * kerf + length <= stock:
                b.cuts.append((ref, length))
                break
        else:
            bars.append(Bar(stock, [(ref, length)]))
    return bars

"""Data model for furniture projects: products, parts and hardware lines.

A project's build.py describes its furniture as Parts (cut from sheet or bar stock) and
HardwareLines (bought items, counted). Each refers to a Product from a catalogue, so the
cut list, the bill of materials, the costs and the IFC model all come from one source.

Units: millimetres for sizes and positions, euros for prices.
"""

from dataclasses import dataclass, field
from typing import Literal

PriceStatus = Literal["listed", "estimate", "quote needed"]


@dataclass(frozen=True)
class Product:
    """Something bought. `price` is per `unit`, incl. VAT, as seen on `price_date`.

    price_status: "listed" = read off a shop page or listing on price_date (still check before buying);
    "estimate" = our guess; "quote needed" = made to order, ask the maker.
    """
    key: str
    name: str
    brand: str
    spec: str                      # size, grade, article number: what to ask for at the counter
    unit: str                      # "sheet", "piece", "pack of 50", "can 0.375 l"
    price: float | None
    price_status: PriceStatus
    price_date: str
    supplier: str
    url: str = ""
    notes: str = ""
    pack: int = 1                  # pieces per unit (screws, anchors)


@dataclass(frozen=True)
class Sheet:
    """A sheet material. `length` runs along the face grain."""
    product: Product
    length: float
    width: float
    thickness: float
    e_modulus: float               # N/mm2, bending along the face grain (mean, short term)
    k_def: float                   # creep factor for permanent load, service class 1 (EN 1995)
    density: float                 # kg/m3


@dataclass(frozen=True)
class FlatBar:
    """Flat steel bar stock, for brackets made to order."""
    width: float                   # mm, across the bar
    thickness: float               # mm
    grade: str = "S235"
    fy: float = 235.0              # N/mm2
    e_modulus: float = 210_000.0


@dataclass
class Part:
    """One kind of part cut from a sheet: qty identical pieces, length along the grain."""
    ref: str
    name: str
    qty: int
    length: float
    width: float
    sheet: Sheet
    edges: str = "sanded, arrises broken"
    notes: str = ""
    # positions of each piece in the project's coordinates (mm): (x, y, z) of the min corner,
    # length along x, width along y, thickness along z
    positions: list[tuple[float, float, float]] = field(default_factory=list)

    @property
    def thickness(self) -> float:
        return self.sheet.thickness


@dataclass
class HardwareLine:
    """A counted, bought item: brackets, anchors, screws, finish."""
    ref: str
    name: str
    qty: int                       # pieces needed (not packs)
    product: Product
    notes: str = ""

    @property
    def units_to_buy(self) -> int:
        return -(-self.qty // self.product.pack)   # ceiling division

    @property
    def cost(self) -> float | None:
        p = self.product.price
        return None if p is None else round(self.units_to_buy * p, 2)


@dataclass(frozen=True)
class BoxPanel:
    """A carcass panel declared as an axis-aligned box in project coordinates (mm):
    box = (x, y, z, dx, dy, dz). Its cut size is derived from the box (the two largest extents;
    the smallest is the thickness), so the cut list follows the model and can't drift from it.
    The longest extent is taken as the length, along the grain."""
    code: str                      # one letter per kind of panel, as on the drawing
    name: str
    unit: str                      # the carcass it belongs to ("Tray bay", "Bench")
    box: tuple[float, float, float, float, float, float]
    shows: str = ""                # edges on show in the finished piece

    @property
    def dims(self) -> tuple[float, float, float]:
        d = sorted(self.box[3:], reverse=True)
        return round(d[0], 1), round(d[1], 1), round(d[2], 1)


def parts_from_panels(panels: list[BoxPanel], sheet: Sheet, edges: str = "sanded, arrises broken, oiled") -> list[Part]:
    """Group identical panels (same code, name and cut size) into Parts for the cut list and nesting."""
    groups: dict[tuple, list[BoxPanel]] = {}
    for p in panels:
        length, width, thick = p.dims
        if abs(thick - sheet.thickness) > 0.5:
            raise ValueError(f"panel {p.code} is {thick} thick, the sheet {sheet.thickness}")
        groups.setdefault((p.code, p.name, length, width), []).append(p)
    parts = []
    for (code, name, length, width), ps in sorted(groups.items()):
        parts.append(Part(code, name, len(ps), length, width, sheet, edges=edges,
                          notes=("on show: " + ps[0].shows) if ps[0].shows else "",
                          positions=[tuple(p.box[:3]) for p in ps]))
    return parts

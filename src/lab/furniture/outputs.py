"""Shop outputs: cut list (CSV and Markdown), shopping list with costs, cutting diagram (SVG)."""

import csv
from collections import Counter
from html import escape
from pathlib import Path

from .model import HardwareLine, Part, Product
from .nesting import Layout


def md_table(header: list[str], rows: list[list]) -> str:
    out = ["| " + " | ".join(header) + " |", "| " + " | ".join("---" for _ in header) + " |"]
    out += ["| " + " | ".join(str(c) for c in r) + " |" for r in rows]
    return "\n".join(out)


def mm(v: float) -> str:
    return f"{v:g}"


CUT_HEADER = ["Ref", "Part", "Qty", "Length (grain)", "Width", "Thick", "Material", "Edges", "Notes"]


def cut_rows(parts: list[Part]) -> list[list]:
    return [[p.ref, p.name, p.qty, mm(p.length), mm(p.width), mm(p.thickness),
             f"{p.sheet.product.name} {mm(p.thickness)} mm", p.edges, p.notes] for p in parts]


def write_cutlist_csv(parts: list[Part], path: Path) -> None:
    with open(path, "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(CUT_HEADER)
        w.writerows(cut_rows(parts))


def shopping_lines(layouts: dict[str, Layout], hardware: list[HardwareLine],
                   cut_product: Product | None = None) -> list[tuple[str, int, Product, str]]:
    """(what, units to buy, product, note) for sheets, cuts and hardware."""
    lines = []
    for _, lay in layouts.items():
        prod = lay.sheets[0].sheet.product
        lines.append(("Sheet", len(lay.sheets), prod, f"waste {lay.waste:.0%}"))
        if cut_product:
            lines.append(("Cuts", lay.cuts, cut_product, f"{len(lay.sheets)} sheet(s), kerf {mm(lay.kerf)} mm"))
    for h in hardware:
        lines.append((h.name, h.units_to_buy, h.product, f"{h.qty} needed" + (f"; {h.notes}" if h.notes else "")))
    return lines


def shopping_md(lines) -> tuple[str, dict[str, float]]:
    rows, totals = [], Counter()
    for what, units, prod, note in lines:
        cost = None if prod.price is None else round(units * prod.price, 2)
        if cost is not None:
            totals[prod.price_status] += cost
        price = "–" if prod.price is None else f"{prod.price:.2f}"
        link = f"[{prod.supplier}]({prod.url})" if prod.url else prod.supplier
        rows.append([what, f"{units} × {prod.unit}", f"{prod.brand}: {prod.name}", prod.spec, link,
                     price, "–" if cost is None else f"{cost:.2f}", prod.price_status, note])
    table = md_table(["Item", "Buy", "Product", "Ask for", "Where", "EUR/unit", "EUR", "Price", "Note"], rows)
    return table, dict(totals)


def write_cutting_svg(layout: Layout, path: Path, title: str) -> None:
    """One sheet under the other, in mm (viewBox), with parts, offcuts and labels."""
    path.write_text(cutting_svg(layout, title))


def cutting_svg(layout: Layout, title: str, piece_ids: dict[str, list[str]] | None = None,
                app: bool = False) -> str:
    """The cutting diagram as SVG text.

    piece_ids: per part ref, the element ids of its pieces in order; the n-th piece of a ref on the
    sheets gets the n-th id as data-id (the workbench app links it to the 3D view and the tables).
    app: leave out the white background and add classes, so the app's stylesheet can colour it.
    """
    pad, gap, head = 60, 120, 90
    seen: dict[str, int] = {}

    def cls(name: str) -> str:
        return f' class="{name}"' if app else ""

    def pid(ref: str) -> str:
        if not piece_ids or ref not in piece_ids:
            return ""
        n = seen.get(ref, 0)
        seen[ref] = n + 1
        ids = piece_ids[ref]
        return f' data-id="{ids[n]}"' if n < len(ids) else ""
    sh = layout.sheets[0].sheet
    W = sh.length + 2 * pad
    H = head + len(layout.sheets) * (sh.width + gap) + pad
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:g} {H:g}" width="1200" '
         f'height="{round(1200 * H / W)}" '
         f'font-family="Helvetica, Arial, sans-serif">',
         *([] if app else ['<rect width="100%" height="100%" fill="#ffffff"/>']),
         f'<text x="{pad}" y="50" font-size="40" fill="#222"{cls("title")}>{escape(title)}</text>']
    for i, sl in enumerate(layout.sheets):
        oy = head + i * (sh.width + gap)
        s.append(f'<text x="{pad}" y="{oy + 30}" font-size="26" fill="#444"{cls("label")}>Sheet {i + 1}: '
                 f'{escape(sh.product.spec)} (grain →)</text>')
        oy += 45
        s.append(f'<rect x="{pad}" y="{oy}" width="{sh.length}" height="{sh.width}" fill="#eee" '
                 f'stroke="#999" stroke-width="3" stroke-dasharray="12 8"{cls("sheet")}/>')
        for p in sl.pieces:
            x, y = pad + p.x, oy + p.y
            ident = pid(p.ref)
            if app:
                s.append(f'<g{ident} class="piece">')
            s.append(f'<rect x="{x:g}" y="{y:g}" width="{p.length:g}" height="{p.width:g}" '
                     f'fill="#e8c98f" stroke="#5a4321" stroke-width="3"/>')
            fs = min(42, p.width * 0.35)
            s.append(f'<text x="{x + p.length / 2:g}" y="{y + p.width / 2 + fs * 0.35:g}" font-size="{fs:g}" '
                     f'text-anchor="middle" fill="#3a2a10">{escape(p.ref)}  {mm(p.length)} × {mm(p.width)}</text>')
            if app:
                s.append('</g>')
        for st in sl.strips:
            rest = sh.length - layout.trim - st.used
            if rest > 1:
                x = pad + layout.trim + st.used
                s.append(f'<text x="{x + rest / 2:g}" y="{oy + st.y + st.width / 2 + 8:g}" font-size="22" '
                         f'text-anchor="middle" fill="#777"{cls("note")}>offcut {mm(round(rest))}</text>')
        top = sl.strips[-1].y + sl.strips[-1].width + layout.kerf
        if sh.width - top >= 40:
            s.append(f'<text x="{pad + sh.length / 2:g}" y="{oy + (top + sh.width) / 2 + 10:g}" font-size="28" '
                     f'text-anchor="middle" fill="#777"{cls("note")}>offcut {mm(sh.length)} × {mm(round(sh.width - top))}</text>')
    s.append(f'<text x="{pad}" y="{H - 20}" font-size="22" fill="#555"{cls("label")}>Kerf {mm(layout.kerf)} mm, '
             f'edge trim {mm(layout.trim)} mm, {layout.cuts} cuts, waste {layout.waste:.0%}. '
             f'Rip the strips first, then crosscut.</text>')
    s.append("</svg>")
    return "\n".join(s)

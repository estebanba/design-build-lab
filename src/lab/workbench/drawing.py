"""Orthographic drawings (SVG) from the boxes a build script wrote into its IFC.

The elements come from `FurnitureModel.elements`: each has a GlobalId, a material key and shapes as
axis-aligned boxes in mm (`min`, `size`) in project coordinates (x along the wall, y out of the wall,
z up). The SVG is in mm too (viewBox). Every element is a `<g data-id="GlobalId">`, so the app can
link it to the 3D view and the tables. Colours are attributes, overridden by the app's stylesheet
through the classes (`el`, `mat-<key>`, `wall`, `floor`, `dim`, `label`, `title`).
"""

from html import escape

FILL = {"board": "#e8c98f", "steel": "#3a3a3c", "anchor": "#9a9aa0", "wall": "#ebe7df"}
STROKE = {"board": "#5a4321", "steel": "#111111", "anchor": "#555555", "wall": "#b9b2a5"}
CONTEXT = {"wall"}           # materials drawn first and quietly: the room, not the build


def _g(v: float) -> str:
    return f"{round(v, 2):g}"


def ortho_svg(elements: list[dict], view: str, title: str, cut_x: float | None = None,
              frame: dict | None = None, pad: float = 160) -> str:
    """view "front": looking at the wall (x right, z up), nearer elements on top.
    view "side": a section at x = cut_x (y right, away from the wall; z up), only elements it cuts.
    frame: context lines. front: {"x": (x0, x1), "floor": z}; side: {"wall": y, "floor": z}."""
    frame = frame or {}
    if view == "front":
        u, v, depth = 0, 2, 1
        shown = sorted(elements, key=lambda e: (e["material"] not in CONTEXT,
                                                max(s["min"][1] + s["size"][1] for s in e["shapes"])))
    elif view == "side":
        if cut_x is None:
            raise ValueError("a side section needs cut_x")
        u, v, depth = 1, 2, 0
        shown = [e for e in elements
                 if any(s["min"][0] <= cut_x <= s["min"][0] + s["size"][0] for s in e["shapes"])]
        shown = sorted(shown, key=lambda e: (e["material"] not in CONTEXT, e["material"] != "board"))
    else:
        raise ValueError(f"unknown view {view!r}")

    boxes = [s for e in shown for s in e["shapes"]
             if view == "front" or s["min"][0] <= cut_x <= s["min"][0] + s["size"][0]]
    if not boxes:
        raise ValueError("nothing to draw")
    u0 = min(s["min"][u] for s in boxes)
    u1 = max(s["min"][u] + s["size"][u] for s in boxes)
    v0 = min(s["min"][v] for s in boxes)
    v1 = max(s["min"][v] + s["size"][v] for s in boxes)
    if view == "front" and "x" in frame:
        u0, u1 = min(u0, frame["x"][0]), max(u1, frame["x"][1])
    if view == "side" and "wall" in frame:
        u0 = min(u0, frame["wall"] - 150)
    if "floor" in frame:
        v0 = min(v0, frame["floor"])
    left, top = u0 - pad, v1 + pad + 0.1 * (u1 - u0 + 2 * pad)         # svg x = u - left, svg y = top - v
    W, H = (u1 + pad) - left, top - (v0 - pad)

    fs = W / 55                                   # text scales with the sheet, so it reads at panel size

    def X(a):
        return _g(a - left)

    def Y(a):
        return _g(top - a)

    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {_g(W)} {_g(H)}" '
           f'font-family="Helvetica, Arial, sans-serif">',
           f'<text x="{_g(pad / 2)}" y="{_g(fs * 1.6)}" font-size="{_g(fs * 1.2)}" fill="#222" class="title">{escape(title)}</text>']
    line = 'stroke="#777" stroke-width="1" vector-effect="non-scaling-stroke"'
    if view == "front" and "x" in frame:
        x0, x1 = frame["x"]
        for x in (x0, x1):
            out.append(f'<line x1="{X(x)}" y1="{Y(v0 - pad / 2)}" x2="{X(x)}" y2="{Y(v1 + pad / 2)}" '
                       f'{line} class="wall"/>')
        out.append(f'<text x="{X((x0 + x1) / 2)}" y="{Y(v1 + pad / 2) }" dy="{_g(-fs / 2)}" font-size="{_g(fs)}" '
                   f'text-anchor="middle" fill="#555" class="dim">{_g(x1 - x0)} between the reveals</text>')
    if view == "side" and "wall" in frame:
        w = frame["wall"]
        out.append(f'<rect x="{X(w - 150)}" y="{Y(v1 + pad / 2)}" width="150" height="{_g(v1 - v0 + pad)}" '
                   f'fill="#ddd" class="wall-fill"/>')
        out.append(f'<line x1="{X(w)}" y1="{Y(v0 - pad / 2)}" x2="{X(w)}" y2="{Y(v1 + pad / 2)}" '
                   f'{line} class="wall"/>')
    if "floor" in frame:
        f = frame["floor"]
        out.append(f'<line x1="{X(u0 - pad / 2)}" y1="{Y(f)}" x2="{X(u1 + pad / 2)}" y2="{Y(f)}" '
                   f'{line} class="floor"/>')

    for e in shown:
        mat = e["material"]
        shapes = e["shapes"] if view == "front" else [
            s for s in e["shapes"] if s["min"][0] <= cut_x <= s["min"][0] + s["size"][0]]
        out.append(f'<g data-id="{e["guid"]}" class="el mat-{escape(mat)}">'
                   f'<title>{escape(e["name"])}</title>')
        for s in shapes:
            a, b = s["min"][u], s["min"][v]
            da, db = s["size"][u], s["size"][v]
            out.append(f'<rect x="{X(a)}" y="{Y(b + db)}" width="{_g(da)}" height="{_g(db)}" '
                       f'fill="{FILL.get(mat, "#ccc")}" stroke="{STROKE.get(mat, "#333")}" stroke-width="1" '
                       f'vector-effect="non-scaling-stroke"/>')
        out.append("</g>")

    # levels: each board's underside, at the right
    for e in shown:
        if e["ifc_class"] != "IfcFurniture" or not e.get("tag"):          # label the shelves only
            continue
        s = e["shapes"][0]
        z = s["min"][2]
        ux = (s["min"][u] + s["size"][u]) + fs / 2
        out.append(f'<text x="{X(ux)}" y="{Y(z)}" dy="{_g(fs / 3)}" font-size="{_g(fs)}" fill="#555" class="label">'
                   f'{escape(e["tag"])} {_g(z)}</text>')
    out.append("</svg>")
    return "\n".join(out)

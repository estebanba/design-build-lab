"""Plans, sections and elevations cut from any IFC model, as SVG for the workbench app.

The model's geometry comes from IfcOpenShell's iterator in world coordinates. Each element's triangles are
merged into planar faces (a box gives six faces, not twelve triangles). A view looks along a direction, at
the geometry beyond an optional cutting plane:

- **beyond**: every face that looks towards the viewer is projected, and the faces are drawn from far to
  near with their outlines (the painter's order), so nearer faces hide farther ones;
- **cut**: what the plane cuts is filled solid and outlined heavier, on top.

The sheet is in millimetres of the model (1 unit = 1 mm), x to the right and y down as SVG wants. Each face
and cut belongs to a `<g data-id="GlobalId">` with classes `el`, `ifc-<class>`, `mat-<material>` and `cut`
or `beyond`, so the app can select, hover and (with `axes`) edit as in the parametric drawings. Colours are
attributes, overridden by the app's stylesheet.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from html import escape

import numpy as np

SKIP = ("IfcOpeningElement", "IfcSpace", "IfcAnnotation", "IfcGrid", "IfcVirtualElement")
CUT_FILL = {"IfcWall": "#5b5650", "IfcWallStandardCase": "#5b5650", "IfcSlab": "#6d675f", "IfcRoof": "#6d675f",
            "IfcColumn": "#3f3b37", "IfcBeam": "#3f3b37", "IfcFooting": "#6d675f", "IfcStair": "#8a8378"}


@dataclass
class Mesh:
    guid: str
    name: str
    ifc_class: str
    material: str
    rgb: tuple[float, float, float]
    verts: np.ndarray            # (n, 3) metres, world
    faces: np.ndarray            # (m, 3) vertex indices


@dataclass
class View:
    """What a sheet shows. `u` and `v` are the sheet's right and up, as world unit vectors; the viewer looks
    along -(u x v). With `cut`, only what lies beyond the plane at that depth (metres along the view
    direction, measured as `point . look`) is drawn, and what the plane cuts is filled."""
    id: str
    title: str
    u: tuple[float, float, float]
    v: tuple[float, float, float]
    cut: float | None = None
    axes: str | None = None      # the project axes u and v stand for, for editing in the app ("xz", "yz")
    labels: list[tuple] = field(default_factory=list)  # (world point (m), text) or (point, text, size in mm)
    # rooms: (world point at the middle (m), name, area m2, room width (mm)): named in a size that fits
    rooms: list[tuple] = field(default_factory=list)
    # dimension lines: two world points (m) and the line's offset from them on the sheet (mm, along the normal
    # to the measured direction: positive is to the left of a->b, so above a left-to-right dimension)
    dims: list[tuple[tuple[float, float, float], tuple[float, float, float], float]] = field(default_factory=list)
    context: set[str] = field(default_factory=set)   # GlobalIds of the room around the build: drawn, but not fitted to
    only: set[str] | None = None                       # draw only these GlobalIds (and the context)
    # 2D symbols drawn over the plan (door swings): (GlobalId, [polylines of world points, m])
    symbols: list[tuple[str, list[np.ndarray]]] = field(default_factory=list)


def meshes(ifc_file, include=None) -> list[Mesh]:
    """Every product with a body, as triangles in world coordinates (metres)."""
    import multiprocessing

    import ifcopenshell.geom
    import ifcopenshell.util.element

    s = ifcopenshell.geom.settings()
    s.set("use-world-coords", True)
    s.set("weld-vertices", True)
    kw = {"include": include} if include else {}
    it = ifcopenshell.geom.iterator(s, ifc_file, min(8, multiprocessing.cpu_count()), **kw)
    out: list[Mesh] = []
    if not it.initialize():
        return out
    while True:
        sh = it.get()
        el = ifc_file.by_id(sh.id)
        if not el.is_a(SKIP[0]) and not any(el.is_a(c) for c in SKIP):
            g = sh.geometry
            verts = np.array(g.verts, dtype=float).reshape(-1, 3)
            faces = np.array(g.faces, dtype=int).reshape(-1, 3)
            mats = g.materials
            rgb = tuple(mats[0].diffuse.components) if len(mats) else (0.8, 0.8, 0.8)
            m_ = ifcopenshell.util.element.get_material(el)
            mat = (getattr(m_, "Name", None) or "") if m_ else ""
            if len(faces):
                out.append(Mesh(el.GlobalId, el.Name or "", el.is_a(), mat, rgb, verts, faces))
        if not it.next():
            break
    return out


# ---------------------------------------------------------------- faces
SMOOTH = np.cos(np.radians(30))   # neighbouring triangles closer than this in angle are one face (a pipe's side)


def _faces(m: Mesh, look: np.ndarray) -> list[list[np.ndarray]]:
    """The mesh's faces that look towards the viewer, each as boundary loops ((k, 3) world points).
    Neighbouring front-facing triangles whose normals differ by less than 30 degrees are one face, so a box
    gives its three visible sides and a pipe one strip; the edges between them are dropped."""
    v, f = m.verts, m.faces
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = np.cross(b - a, c - a)
    ln = np.linalg.norm(n, axis=1)
    keep = ln > 1e-12
    n[keep] /= ln[keep, None]
    keep &= (n @ look) < -1e-6
    idx = np.nonzero(keep)[0]
    if not len(idx):
        return []
    # union neighbours that share an edge and bend less than SMOOTH
    parent = {int(t): int(t) for t in idx}

    def root(t):
        while parent[t] != t:
            parent[t] = parent[parent[t]]
            t = parent[t]
        return t

    by_edge: dict[tuple[int, int], int] = {}
    for t in idx:
        t = int(t)
        for e in ((f[t, 0], f[t, 1]), (f[t, 1], f[t, 2]), (f[t, 2], f[t, 0])):
            k = (int(min(e)), int(max(e)))
            o = by_edge.get(k)
            if o is None:
                by_edge[k] = t
            elif n[o] @ n[t] > SMOOTH:
                ra, rb = root(o), root(t)
                if ra != rb:
                    parent[ra] = rb
    groups: dict[int, list[int]] = {}
    for t in parent:
        groups.setdefault(root(t), []).append(t)
    out = []
    for tris in groups.values():
        edges: dict[tuple[int, int], int] = {}
        for t in tris:
            for e in ((int(f[t, 0]), int(f[t, 1])), (int(f[t, 1]), int(f[t, 2])), (int(f[t, 2]), int(f[t, 0]))):
                rev = (e[1], e[0])
                if rev in edges:
                    edges[rev] -= 1
                    if not edges[rev]:
                        del edges[rev]
                else:
                    edges[e] = edges.get(e, 0) + 1
        nxt: dict[int, list[int]] = {}
        for (s0, e0) in edges:
            nxt.setdefault(s0, []).append(e0)
        loops = []
        while nxt:
            s0 = next(iter(nxt))
            loop = [s0]
            cur = s0
            while True:
                lst = nxt.get(cur)
                if not lst:
                    break
                e0 = lst.pop()
                if not lst:
                    del nxt[cur]
                if e0 == s0:
                    break
                loop.append(e0)
                cur = e0
            if len(loop) >= 3:
                loops.append(v[loop])
        if loops:
            out.append(loops)
    return out


def _clip(poly: np.ndarray, look: np.ndarray, cut: float) -> np.ndarray:
    """The part of a polygon at depth >= cut (beyond the plane), Sutherland-Hodgman."""
    dep = poly @ look - cut
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        dp, dq = dep[i], dep[(i + 1) % len(poly)]
        if dp >= 0:
            out.append(p)
        if (dp >= 0) != (dq >= 0):
            out.append(p + (q - p) * (dp / (dp - dq)))
    return np.array(out) if len(out) >= 3 else np.empty((0, 3))


def _section(m: Mesh, look: np.ndarray, cut: float) -> list[np.ndarray]:
    """The loops where the plane cuts the mesh (world points)."""
    v, f = m.verts, m.faces
    dep = v @ look - cut
    segs = []
    for t in f:
        dd = dep[t]
        if (dd > 0).all() or (dd < 0).all():
            continue
        pts = []
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            da, db = dep[a], dep[b]
            if (da >= 0) != (db >= 0) and da != db:
                pts.append(v[a] + (v[b] - v[a]) * (da / (da - db)))
        if len(pts) == 2:
            segs.append(pts)
    if not segs:
        return []
    # chain segments into loops by their rounded end points
    r = lambda p: tuple(np.round(p, 5))  # noqa: E731
    adj: dict[tuple, list[tuple]] = {}
    pos = {}
    for a, b in segs:
        ka, kb = r(a), r(b)
        if ka == kb:
            continue
        adj.setdefault(ka, []).append(kb)
        adj.setdefault(kb, []).append(ka)
        pos[ka], pos[kb] = a, b
    loops = []
    seen = set()
    for start in list(adj):
        if start in seen:
            continue
        loop = [start]
        seen.add(start)
        prev, cur = None, start
        while True:
            nxts = [k for k in adj[cur] if k != prev and k not in seen]
            if not nxts:
                break
            prev, cur = cur, nxts[0]
            seen.add(cur)
            loop.append(cur)
        if len(loop) >= 3:
            loops.append(np.array([pos[k] for k in loop]))
    return loops


# hatches for what a plane cuts, chosen by the material's name (keywords, any language the models use); an
# element whose material says nothing keeps its solid fill. Pattern units are sheet mm, so a hatch reads at 1:50.
HATCH = [
    (("concrete", "beton", "paving"), "concrete"),
    (("brick", "masonry", "mauer", "ziegel", "block"), "masonry"),
    (("plaster", "putz", "plasterboard", "gypsum", "gips"), "plaster"),
    (("insulation", "dämm", "daemm", "mineral wool", "eps", "xps"), "insulation"),
    (("timber", "wood", "holz", "spruce", "fichte", "pine", "oak", "eiche", "batten", "3-schicht", "board", "plywood"), "timber"),
    (("steel", "stahl", "metal", "alumin"), "steel"),
]
PATTERNS = """<defs>
<pattern id="h-concrete" patternUnits="userSpaceOnUse" width="60" height="60"><rect width="60" height="60" fill="#d9d5ce"/>
<circle cx="12" cy="14" r="3" fill="#8a847b"/><circle cx="41" cy="9" r="2" fill="#8a847b"/><circle cx="30" cy="38" r="3.5" fill="#8a847b"/>
<circle cx="52" cy="47" r="2.5" fill="#8a847b"/><circle cx="9" cy="50" r="2" fill="#8a847b"/></pattern>
<pattern id="h-masonry" patternUnits="userSpaceOnUse" width="40" height="40" patternTransform="rotate(45)">
<rect width="40" height="40" fill="#e6c9b8"/><line x1="0" y1="0" x2="0" y2="40" stroke="#7a4a35" stroke-width="5"/></pattern>
<pattern id="h-plaster" patternUnits="userSpaceOnUse" width="30" height="30"><rect width="30" height="30" fill="#eeeae3"/>
<circle cx="8" cy="9" r="1.5" fill="#9b958c"/><circle cx="22" cy="21" r="1.5" fill="#9b958c"/></pattern>
<pattern id="h-insulation" patternUnits="userSpaceOnUse" width="60" height="30"><rect width="60" height="30" fill="#f4efe4"/>
<path d="M0 15 Q15 0 30 15 T60 15" fill="none" stroke="#8a847b" stroke-width="3"/></pattern>
<pattern id="h-timber" patternUnits="userSpaceOnUse" width="40" height="40" patternTransform="rotate(45)">
<rect width="40" height="40" fill="#e8c98f"/><line x1="0" y1="0" x2="0" y2="40" stroke="#8b6a3a" stroke-width="3"/>
<line x1="20" y1="0" x2="20" y2="40" stroke="#8b6a3a" stroke-width="1.5"/></pattern>
<pattern id="h-steel" patternUnits="userSpaceOnUse" width="20" height="20"><rect width="20" height="20" fill="#3f3b37"/></pattern>
</defs>"""


def _hatch(material: str) -> str | None:
    m = material.lower()
    return next((h for keys, h in HATCH if any(k in m for k in keys)), None)


def _hex(rgb) -> str:
    return "#" + "".join(f"{max(0, min(255, round(c * 255))):02x}" for c in rgb[:3])


def _mix(rgb, w: float, to=(1.0, 1.0, 1.0)):
    return tuple(c * (1 - w) + t * w for c, t in zip(rgb, to))


def _g(x: float) -> str:
    return f"{round(float(x), 1):g}"


def draw(ms: list[Mesh], view: View, pad: float = 300.0) -> str:
    """One sheet as SVG text (see the module's docstring)."""
    u, v = np.array(view.u, float), np.array(view.v, float)
    look = -np.cross(u, v)                              # from the viewer into the sheet
    items = []                                          # (depth, kind, mesh, 2D loops)
    cuts = []
    for m in ms:
        if view.only is not None and m.guid not in view.only and m.guid not in view.context:
            continue
        if view.cut is not None and (m.verts @ look).max() < view.cut:
            continue                                    # wholly in front of the plane
        for loops in _faces(m, look):
            kept = []
            for lp in loops:
                if view.cut is not None:
                    lp = _clip(lp, look, view.cut)
                if len(lp):
                    kept.append(lp)
            if not kept:
                continue
            depth = float(np.mean(np.concatenate(kept) @ look))
            items.append((depth, m, [np.c_[lp @ u, lp @ v] * 1000 for lp in kept]))
        if view.cut is not None:
            loops = _section(m, look, view.cut)
            if loops:
                cuts.append((m, [np.c_[lp @ u, lp @ v] * 1000 for lp in loops]))
    if not items and not cuts:
        raise ValueError(f"nothing to draw in {view.title}")
    # the sheet covers the bulk of the model: each element's extent, without the few that reach far out
    # (a borehole 30 m down, a site boundary) and would leave the building a speck
    ext = []
    for m, lps in [(m, lps) for _, m, lps in items] + cuts:
        if m.guid in view.context and len(items) + len(cuts) > len(view.context):
            continue
        P = np.concatenate(lps)
        ext.append(np.r_[P.min(axis=0), P.max(axis=0)])
    E = np.array(ext)
    if len(E) >= 20:
        lo_, hi_ = np.percentile(E[:, :2], 2, axis=0), np.percentile(E[:, 2:], 98, axis=0)
        span = hi_ - lo_
        lo_, hi_ = np.maximum(lo_ - 0.15 * span, E[:, :2].min(axis=0)), np.minimum(hi_ + 0.15 * span, E[:, 2:].max(axis=0))
    else:
        lo_, hi_ = E[:, :2].min(axis=0), E[:, 2:].max(axis=0)
    for a, b, _ in view.dims:                          # dimension lines stay on the sheet
        for q in (np.array(a, float), np.array(b, float)):
            p2 = np.array([q @ u, q @ v]) * 1000
            lo_, hi_ = np.minimum(lo_, p2), np.maximum(hi_, p2)
    x0, y0 = lo_ - pad
    x1, y1 = hi_ + pad
    W, H = x1 - x0, y1 - y0
    head = 0.1 * W
    X = lambda a: a - x0                                # noqa: E731
    Y = lambda b: y1 - b + head                         # noqa: E731
    fs = max(W, H) / 70

    def path(lps) -> str:
        return " ".join("M" + " L".join(f"{_g(X(p[0]))},{_g(Y(p[1]))}" for p in lp) + " Z" for lp in lps)

    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {_g(W)} {_g(H + head)}" '
           f'font-family="Helvetica, Arial, sans-serif">',
           f'<text x="{_g(pad / 2)}" y="{_g(fs * 1.6)}" font-size="{_g(fs * 1.2)}" fill="#222" class="title">'
           f'{escape(view.title)}</text>']
    out.append(PATTERNS)
    line = 'stroke-width="1" vector-effect="non-scaling-stroke" stroke-linejoin="round"'
    ctx = lambda m: " mat-wall context" if m.guid in view.context else ""  # noqa: E731  (the app's fit leaves the room out)
    for _, m, lps in sorted(items, key=lambda t: -t[0]):         # far first
        fill = _hex(_mix(m.rgb, 0.35))
        out.append(f'<g data-id="{m.guid}" class="el beyond ifc-{m.ifc_class} mat-{escape(_slug(m.material))}{ctx(m)}">'
                   f'<title>{escape(m.name)}</title><path d="{path(lps)}" fill="{fill}" fill-rule="evenodd" '
                   f'stroke="#333" {line}/></g>')
    for m, lps in cuts:
        h = _hatch(m.material) if m.guid not in view.context else None
        fill = f"url(#h-{h})" if h else CUT_FILL.get(m.ifc_class, _hex(_mix(m.rgb, 0.0)))
        out.append(f'<g data-id="{m.guid}" class="el cut ifc-{m.ifc_class} mat-{escape(_slug(m.material))}{ctx(m)}">'
                   f'<title>{escape(m.name)}</title><path d="{path(lps)}" fill="{fill}" fill-rule="evenodd" '
                   f'stroke="#111" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></g>')
    for guid, lines in view.symbols:
        d = " ".join("M" + " L".join(f"{_g(X(p @ u * 1000))},{_g(Y(p @ v * 1000))}" for p in ln) for ln in lines)
        out.append(f'<g data-id="{guid}" class="el swing"><path d="{d}" fill="none" stroke="#333" stroke-width="1" '
                   f'vector-effect="non-scaling-stroke"/></g>')
    for a, b, off in view.dims:
        out.append(_dim(np.array(a, float), np.array(b, float), off, u, v, X, Y, fs))
    for lab in view.labels:
        q, text = np.array(lab[0], float), lab[1]
        size = lab[2] if len(lab) > 2 else fs
        out.append(f'<text x="{_g(X(q @ u * 1000))}" y="{_g(Y(q @ v * 1000))}" font-size="{_g(size)}" fill="#555" '
                   f'class="label">{escape(text)}</text>')
    for p, name, area, width in view.rooms:
        q = np.array(p, float)
        x, y = X(q @ u * 1000), Y(q @ v * 1000)
        # a name fits its room: at most the sheet's text size, and narrow enough for the room's width
        size = min(fs, 0.85 * width / (0.55 * max(len(name), 6)))
        out.append(f'<text x="{_g(x)}" y="{_g(y)}" font-size="{_g(size)}" fill="#555" text-anchor="middle" '
                   f'class="label room" data-room="{escape(name)}">{escape(name)}'
                   + (f'<tspan x="{_g(x)}" dy="{_g(size * 1.2)}">{area:.1f} m²</tspan>' if area > 0.5 else "")
                   + "</text>")
    out.append("</svg>")
    return "\n".join(out)


def _dim(a, b, off, u, v, X, Y, fs) -> str:
    """A dimension: extension lines, the dimension line with ticks, and its length in mm above it."""
    pa, pb = np.array([a @ u, a @ v]) * 1000, np.array([b @ u, b @ v]) * 1000
    d = pb - pa
    L = float(np.hypot(*d))
    if L < 0.5:
        return ""
    t = d / L
    n = np.array([-t[1], t[0]])                         # left of a->b
    qa, qb = pa + n * off, pb + n * off
    S = lambda q: f"{_g(X(q[0]))},{_g(Y(q[1]))}"        # noqa: E731
    tick = (t + n) * fs * 0.35
    st = 'stroke="#555" stroke-width="1" vector-effect="non-scaling-stroke"'
    mid = (qa + qb) / 2 + n * fs * 0.4
    ang = -np.degrees(np.arctan2(t[1], t[0]))
    if ang <= -90 or ang > 90:
        ang += 180
    gap = np.sign(off) * fs * 0.3 if off else 0
    return (f'<g class="dim"><path d="M{S(pa + n * gap)} L{S(qa + n * fs * 0.3 * np.sign(off or 1))} '
            f'M{S(pb + n * gap)} L{S(qb + n * fs * 0.3 * np.sign(off or 1))} M{S(qa)} L{S(qb)} '
            f'M{S(qa - tick)} L{S(qa + tick)} M{S(qb - tick)} L{S(qb + tick)}" fill="none" {st}/>'
            f'<text x="{_g(X(mid[0]))}" y="{_g(Y(mid[1]))}" font-size="{_g(fs * 0.8)}" fill="#555" text-anchor="middle" '
            f'transform="rotate({_g(ang)} {_g(X(mid[0]))} {_g(Y(mid[1]))})" class="label">{L:.0f}</text></g>')


def _slug(s: str) -> str:
    return "".join(c if c.isalnum() else "-" for c in s.lower()).strip("-")[:30] or "none"


# ---------------------------------------------------------------- the views of a whole model
def spaces(ifc_file) -> list[tuple[str, np.ndarray, np.ndarray, float]]:
    """The rooms (IfcSpace): name, bounding box (lo, hi, metres, world) and floor area (m2, from the
    footprint's triangles facing up)."""
    import ifcopenshell.geom

    s = ifcopenshell.geom.settings()
    s.set("use-world-coords", True)
    out = []
    for sp in ifc_file.by_type("IfcSpace"):
        try:
            g = ifcopenshell.geom.create_shape(s, sp).geometry
        except Exception:
            continue
        v = np.array(g.verts, float).reshape(-1, 3)
        f = np.array(g.faces, int).reshape(-1, 3)
        if not len(f):
            continue
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        n = np.cross(b - a, c - a)
        area = float(np.sum(n[n[:, 2] > 0, 2]) / 2)
        out.append((sp.LongName or sp.Name or "", v.min(axis=0), v.max(axis=0), area))
    return out


def model_views(ifc_file, ms: list[Mesh]) -> list[View]:
    """For any model: a plan of each storey (cut 1.2 m above its floor, looking down), two sections through
    the middle of the model (along x and along y, looking at the larger half), and the south elevation
    (looking north, nothing cut)."""
    lo = np.min([m.verts.min(axis=0) for m in ms], axis=0)
    hi = np.max([m.verts.max(axis=0) for m in ms], axis=0)
    mid = (lo + hi) / 2
    views: list[View] = []
    storeys = sorted(ifc_file.by_type("IfcBuildingStorey"), key=lambda s: _elevation(s))
    rooms = spaces(ifc_file)
    for s in storeys:
        z = _elevation(s) + 1.2
        if lo[2] - 0.01 <= z <= hi[2]:
            # the rooms this cut passes through, named at their middle with their floor area
            names = [(tuple(((r_lo + r_hi) / 2 * [1, 1, 0]) + [0, 0, z]), name, area,
                      1000 * float(min(r_hi[0] - r_lo[0], r_hi[1] - r_lo[1])))
                     for name, r_lo, r_hi, area in rooms if r_lo[2] - 0.01 <= z <= r_hi[2] + 0.01 and name]
            views.append(View(f"plan-{s.GlobalId}", f"Plan, {s.Name or 'storey'} (cut at {z:.2f} m)",
                              (1, 0, 0), (0, 1, 0), cut=-z, rooms=names,
                              dims=_overall(ms, z), symbols=door_swings(ifc_file, ms, z)))
    if not views:
        z = lo[2] + 1.2
        views.append(View("plan", f"Plan (cut at {z:.2f} m)", (1, 0, 0), (0, 1, 0), cut=-z))
    views.append(View("section-x", f"Section along x (cut at y = {mid[1]:.2f} m)", (1, 0, 0), (0, 0, 1),
                      cut=float(mid[1])))
    views.append(View("section-y", f"Section along y (cut at x = {mid[0]:.2f} m)", (0, -1, 0), (0, 0, 1),
                      cut=float(mid[0])))
    views.append(View("elevation-south", "Elevation, looking north", (1, 0, 0), (0, 0, 1)))
    return views


def _curve_points(c, M: np.ndarray, scale: float) -> list[np.ndarray]:
    """An IfcPolyline or IfcIndexedPolyCurve (its points; arcs come as their points) in world metres."""
    if c.is_a("IfcPolyline"):
        pts = [list(p.Coordinates) for p in c.Points]
    elif c.is_a("IfcIndexedPolyCurve"):
        pts = [list(p) for p in c.Points.CoordList]
    else:
        return []
    P = np.array([(p + [0.0, 0.0])[:3] for p in pts], float) * scale
    return [(M[:3, :3] @ P.T).T + M[:3, 3]]


def door_swings(ifc_file, ms: list[Mesh], z: float) -> list[tuple[str, list[np.ndarray]]]:
    """Door swings for a plan cut at height z: the door's own 2D symbol when the model has one (a Plan or
    FootPrint representation of curves), else drawn from IFC's convention: the door opens towards the +y axis
    of its placement, SINGLE_SWING_LEFT has its hinge on the left seen along +y (the -x end), RIGHT on the +x
    end, a double door one at each end; the arc's radius is the leaf, the line the open leaf. Sliding, folding
    and undefined doors get no swing. Exporters don't all follow the convention; a model's own symbol wins."""
    import ifcopenshell.util.element as ue
    import ifcopenshell.util.placement as up
    import ifcopenshell.util.unit as un

    scale = un.calculate_unit_scale(ifc_file)
    body = {m.guid: m for m in ms}
    out = []
    for d in ifc_file.by_type("IfcDoor"):
        m = body.get(d.GlobalId)
        if m is None or not (m.verts[:, 2].min() - 0.01 <= z <= m.verts[:, 2].max() + 0.01) or not d.ObjectPlacement:
            continue
        M = up.get_local_placement(d.ObjectPlacement)
        M[:3, 3] *= scale
        own = []
        for r in (d.Representation.Representations if d.Representation else []):
            if r.RepresentationIdentifier in ("Plan", "FootPrint"):
                for it in r.Items:
                    own += _curve_points(it, M, scale)
        if own:
            out.append((d.GlobalId, [np.c_[ln[:, :2], np.full(len(ln), z)] for ln in own]))
            continue
        t = ue.get_type(d)
        op = getattr(d, "OperationType", None) or (getattr(t, "OperationType", None) if t else None) or ""
        hinges = {"SINGLE_SWING_LEFT": ["l"], "SINGLE_SWING_RIGHT": ["r"],
                  "DOUBLE_DOOR_SINGLE_SWING": ["l", "r"]}.get(op)
        if not hinges:
            continue
        L = (np.linalg.inv(M[:3, :3]) @ (m.verts - M[:3, 3]).T).T          # the door's own frame
        x0, x1, yf = L[:, 0].min(), L[:, 0].max(), L[:, 1].max()
        leaf = (x1 - x0) / len(hinges)
        lines = []
        for h in hinges:
            xh, sgn = (x0, 1) if h == "l" else (x1, -1)
            a = np.linspace(0, np.pi / 2, 13)
            arc = np.c_[xh + sgn * leaf * np.cos(a), yf + leaf * np.sin(a), np.zeros(13)]
            lines += [arc, np.array([[xh, yf, 0.0], [xh, yf + leaf, 0.0]])]
        world = [(M[:3, :3] @ ln.T).T + M[:3, 3] for ln in lines]
        out.append((d.GlobalId, [np.c_[w[:, :2], np.full(len(w), z)] for w in world]))
    return out


def _overall(ms: list[Mesh], z: float) -> list:
    """Overall dimensions of a plan: the extent of the walls the cut passes through, along the bottom and up
    the left side."""
    pts = [m.verts for m in ms if m.ifc_class.startswith("IfcWall") and m.verts[:, 2].min() <= z <= m.verts[:, 2].max()]
    if not pts:
        return []
    P = np.concatenate(pts)
    lo, hi = P.min(axis=0), P.max(axis=0)
    gap = 0.06 * max(hi[0] - lo[0], hi[1] - lo[1])
    return [((lo[0], lo[1] - gap, z), (hi[0], lo[1] - gap, z), 0.0),
            ((lo[0] - gap, hi[1], z), (lo[0] - gap, lo[1], z), 0.0)]


def _elevation(storey) -> float:
    """A storey's elevation in metres (from its placement if Elevation is missing)."""
    import ifcopenshell.util.placement as pl
    import ifcopenshell.util.unit as un

    f = storey.file
    scale = un.calculate_unit_scale(f)
    if storey.Elevation is not None:
        return float(storey.Elevation) * scale
    if storey.ObjectPlacement:
        return float(pl.get_local_placement(storey.ObjectPlacement)[2, 3]) * scale
    return 0.0


def model_drawings(path) -> list[dict]:
    """The standard sheets of a model file, as the app's drawing dicts."""
    import ifcopenshell

    f = ifcopenshell.open(str(path))
    ms = meshes(f)
    if not ms:
        return []
    out = []
    for vw in model_views(f, ms):
        try:
            out.append({"id": vw.id, "title": vw.title.split(" (")[0], "svg": draw(ms, vw)})
        except ValueError:
            continue
    return out

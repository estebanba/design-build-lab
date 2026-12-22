"""Parts that run into each other: a check on the shapes a ShapeRecorder recorded (boxes, cylinders, extruded
profiles, with their drilled holes taken out).

Two parts clash where a point lies inside both. For each pair whose bounding boxes overlap by more than the
tolerance, the overlap is sampled on a grid (1 mm by default, coarser for large overlaps) and each point is
tested against both shapes exactly. Holes count as empty, so a screw in its hole or a hinge cup in its bore is
no clash. Parts that touch (a shelf on its bracket) don't clash: the tolerance keeps faces apart.
"""

from __future__ import annotations

import numpy as np

AX = {"x": 0, "y": 1, "z": 2}
PLANE = {"yz": (1, 2, 0), "xz": (0, 2, 1), "xy": (0, 1, 2)}


def _inside_one(P: np.ndarray, s: dict) -> np.ndarray:
    k = s.get("kind", "box")
    lo = np.array(s["min"], float)
    hi = lo + np.array(s["size"], float)
    inb = np.all((P > lo) & (P < hi), axis=1)
    if k == "box" or not inb.any():
        return inb
    if k == "cyl":
        a = AX[s["axis"]]
        c = np.array(s["start"], float)
        o = [i for i in range(3) if i != a]
        r2 = ((P[:, o[0]] - c[o[0]]) ** 2 + (P[:, o[1]] - c[o[1]]) ** 2)
        return inb & (r2 < (s["d"] / 2) ** 2)
    if k == "prism":
        i, j, _ = PLANE[s["plane"]]
        return inb & _in_polygon(P[:, i], P[:, j], np.array(s["pts"], float))
    return inb


def _in_polygon(x, y, poly) -> np.ndarray:
    """Even-odd rule, vectorised over the points."""
    inside = np.zeros(len(x), bool)
    n = len(poly)
    for k in range(n):
        x1, y1 = poly[k]
        x2, y2 = poly[(k + 1) % n]
        cross = (y1 > y) != (y2 > y)
        with np.errstate(divide="ignore", invalid="ignore"):
            xi = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
        inside ^= cross & (x < xi)
    return inside


def inside(P: np.ndarray, s: dict) -> np.ndarray:
    """Which points lie inside the shape, its holes taken out."""
    m = _inside_one(P, s)
    for h in s.get("holes", []):
        if m.any():
            m &= ~_inside_one(P, h)
    return m


def clashes(shapes: dict[str, list[dict]], tol: float = 0.5, ignore=lambda a, b: False) -> list[dict]:
    """Pairs of elements that overlap: [{a, b, size: overlap extent in mm (x, y, z)}], largest first.
    `ignore(a, b)` leaves out pairs that may overlap by design (an anchor in the wall)."""
    keys = list(shapes)
    flat = [(k, s) for k in keys for s in shapes[k]]
    lo = np.array([s["min"] for _, s in flat], float)
    hi = lo + np.array([s["size"] for _, s in flat], float)
    found: dict[tuple[str, str], np.ndarray] = {}
    for i in range(len(flat)):
        olo = np.maximum(lo[i], lo[i + 1:])
        ohi = np.minimum(hi[i], hi[i + 1:])
        cand = np.nonzero(np.all(ohi - olo > tol, axis=1))[0] + i + 1
        for j in cand:
            ka, kb = flat[i][0], flat[j][0]
            if ka == kb or ignore(ka, kb) or ignore(kb, ka):
                continue
            a0, a1 = olo[j - i - 1] + tol / 2, ohi[j - i - 1] - tol / 2
            step = max(1.0, float(np.prod(a1 - a0)) ** (1 / 3) / 40)
            axes = [np.arange(a0[d] + step / 2, a1[d], step) if a1[d] - a0[d] > step else np.array([(a0[d] + a1[d]) / 2])
                    for d in range(3)]
            P = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
            both = inside(P, flat[i][1]) & inside(P, flat[j][1])
            if both.any():
                Q = P[both]
                ext = Q.max(axis=0) - Q.min(axis=0) + step
                key = tuple(sorted((ka, kb)))
                found[key] = np.maximum(found.get(key, 0), ext)
    out = [{"a": a, "b": b, "size": [round(float(v), 1) for v in e]} for (a, b), e in found.items()]
    return sorted(out, key=lambda c: -np.prod(c["size"]))

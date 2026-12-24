"""Bring changes made to a parametric project's model in Bonsai back to its inputs.

A build writes an IFC; the person moves or stretches parts of a copy of it in Bonsai. `from_ifc` compares
that copy with the build it came from, element by element (matched by GlobalId), and works out which input
values explain the changes, with the same measure the drag handles use (`lab.workbench.handles`: how far each
element's faces move per unit of each input, from the project's own element code). Then it rebuilds the
shapes at those values and compares again, so a change no input can express is reported, not lost.

The project's `build.py` provides `WORKBENCH`, `GRIPS` (the elements that stand for each input), `NS` (the
namespace of its GlobalIds) and `_boxes_of(values)` (each element key's boxes, without writing an IFC).
"""

from __future__ import annotations

from pathlib import Path

import numpy as np

from lab.ifc import stable_guid

from . import handles

TOL = 1.0  # mm: smaller differences are the IFC's rounding, not an edit


def _bbox(shapes) -> np.ndarray:
    lo = np.min([s["min"] for s in shapes], axis=0)
    hi = np.max([np.add(s["min"], s["size"]) for s in shapes], axis=0)
    return np.r_[lo, hi]


def ifc_boxes(path: Path) -> dict[str, tuple[np.ndarray, str]]:
    """Every element's bounding box in the project's coordinates (mm; the IFC has y mirrored, see
    lab.furniture.ifc) and its name, by GlobalId."""
    import multiprocessing

    import ifcopenshell
    import ifcopenshell.geom

    f = ifcopenshell.open(str(path))
    s = ifcopenshell.geom.settings()
    s.set("use-world-coords", True)
    out = {}
    it = ifcopenshell.geom.iterator(s, f, multiprocessing.cpu_count(), include=f.by_type("IfcElement"))
    if it.initialize():
        while True:
            sh = it.get()
            el = f.by_id(sh.id)
            v = np.array(sh.geometry.verts, float).reshape(-1, 3) * 1000
            if len(v) and not el.is_a("IfcOpeningElement"):
                v[:, 1] *= -1
                out[el.GlobalId] = (np.r_[v.min(axis=0), v.max(axis=0)], el.Name or el.is_a())
            if not it.next():
                break
    return out


def _snap(p: dict, v: float) -> float:
    step = p.get("step") or 1
    v = round(v / step) * step
    if p.get("min") is not None:
        v = max(p["min"], v)
    if p.get("max") is not None:
        v = min(p["max"], v)
    return float(round(v, 6))


def diff(base: Path, path: Path) -> dict:
    """What changed between the copy as it was made and as it is now, by ifcdiff (IfcOpenShell's model
    comparison: attributes, property sets and geometry): {changed, added, deleted} GlobalIds."""
    import ifcdiff
    import ifcopenshell

    d = ifcdiff.IfcDiff(ifcopenshell.open(str(base)), ifcopenshell.open(str(path)),
                        relationships=["geometry", "attributes", "property"])
    d.diff()
    return {"changed": set(d.change_register), "added": set(d.added_elements), "deleted": set(d.deleted_elements)}


def from_ifc(mod, values: dict, path: Path, base: Path | None = None) -> dict:
    """{values, changes: [{key, label, unit, from, to}], unmapped: [{guid, name, by}], removed: [names],
    added: [names]} for an edited copy of the build made from `values`. With `base` (the copy as it was made),
    ifcdiff says which parts changed, and only those are measured."""
    params = mod.WORKBENCH["params"]
    by_key = {p["key"]: p for p in params}
    full = {p["key"]: values.get(p["key"], p["default"]) for p in params}
    before_shapes = mod._boxes_of(full)
    guid_of = {k: stable_guid(mod.NS, k) for k in before_shapes}
    key_of = {g: k for k, g in guid_of.items()}
    before = {k: _bbox(v) for k, v in before_shapes.items() if v}
    edited = ifc_boxes(path)
    changed = None
    if base and Path(base).is_file():
        dd = diff(Path(base), path)
        changed = dd["changed"] | dd["added"]
        # parts ifcdiff finds unchanged are as they were built: measure only the changed ones
        edited = {g: v for g, v in edited.items() if g in changed or g not in key_of}

    # each input from its grips: the face a grip moves most, measured, divided by how far it moves per unit
    new = dict(full)
    changes = []
    for h in handles(mod._boxes_of, full, mod.GRIPS, guid_of, params):
        p = by_key[h["param"]]
        if p.get("type") == "choice":
            continue
        guesses = []
        for e in h["effects"]:
            if e["id"] not in h["grips"] or e["id"] not in edited:
                continue
            k = key_of[e["id"]]
            a = "xyz".index(e["axis"])
            dlo = edited[e["id"]][0][a] - before[k][a]
            dhi = edited[e["id"]][0][a + 3] - before[k][a + 3]
            coef, d = (e["lo"], dlo) if abs(e["lo"]) >= abs(e["hi"]) else (e["hi"], dhi)
            if coef and abs(d) > TOL:          # only grips that moved: a shelf moved without its brackets counts
                guesses.append(d / coef)
        if not guesses:
            continue
        g = float(np.median(guesses))
        to = _snap(p, full[h["param"]] + g)
        if to != full[h["param"]]:
            new[h["param"]] = to
            changes.append({"key": h["param"], "label": p.get("label", h["param"]), "unit": p.get("unit", ""),
                            "from": full[h["param"]], "to": to})

    # rebuild the shapes at the new values: what still differs is an edit the inputs can't express
    try:
        after = {k: _bbox(v) for k, v in mod._boxes_of(new).items() if v}
    except ValueError as err:                       # the values together are refused by the design's own rules
        return {"values": full, "changes": [], "error": str(err), "unmapped": [], "removed": [], "added": []}
    # an edit no input expresses: a part changed in Bonsai that the rebuild doesn't put there (parts the new
    # values move by themselves, like the tower's back when its width changes, are consequences, not edits)
    unmapped = []
    for g, (box, name) in edited.items():
        k = key_of.get(g)
        if k is None or k not in after or k not in before:
            continue
        if np.abs(box - before[k]).max() <= TOL:
            continue
        delta = np.abs(box - after[k])
        if delta.max() > TOL:
            unmapped.append({"guid": g, "name": name, "by": round(float(delta.max()), 1)})
    removed = sorted(k for k in before if guid_of[k] not in edited and not k.startswith("wall/")) if changed is None else \
        sorted(k for k in before if guid_of[k] in dd["deleted"] and not k.startswith("wall/"))
    added = sorted(name for g, (_, name) in edited.items() if g not in key_of)
    return {"values": new, "changes": changes, "unmapped": sorted(unmapped, key=lambda u: -u["by"]),
            "removed": removed, "added": added}

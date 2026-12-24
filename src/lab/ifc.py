"""IFC helpers shared by the project build scripts.

    uv run python -m lab.ifc check projects/casa-ato/models/casa-ato.ifc [more.ifc ...]

`check` is the lab's acceptance test for a generated model (docs/03_CONVENTIONS.md):
the schema validation must report 0 issues, and every product with a body
representation must triangulate. It exits non-zero otherwise.
"""

import argparse
import multiprocessing
import sys
import uuid
from pathlib import Path

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.guid
import ifcopenshell.validate


def stable_guid(namespace: uuid.UUID, key: str) -> str:
    """GlobalId derived from a stable key (UUID5), so a rebuild keeps the same ids."""
    return ifcopenshell.guid.compress(uuid.uuid5(namespace, key).hex)


def stamp_guids(model, namespace: uuid.UUID, keep=None) -> int:
    """Give every rooted entity a stable GlobalId from its class, name and how many like it came before (in
    file order), so a deterministic build script writes the same ids every time. Entities whose GlobalId
    `keep(entity)` says to keep (ids already made from keys) are left alone. Returns how many were stamped."""
    seen: dict[tuple[str, str], int] = {}
    n = 0
    for e in sorted(model.by_type("IfcRoot"), key=lambda x: x.id()):
        k = (e.is_a(), e.Name or "")
        seen[k] = seen.get(k, 0) + 1
        if keep and keep(e):
            continue
        e.GlobalId = stable_guid(namespace, f"{k[0]}/{k[1]}/{seen[k]}")
        n += 1
    return n


def validate(model) -> list:
    logger = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, logger)
    return logger.statements


def triangulate(model) -> tuple[int, list]:
    """Return (number triangulated, products with a representation that failed)."""
    wanted = {p.id(): p for p in model.by_type("IfcProduct") if p.Representation}
    settings = ifcopenshell.geom.settings()
    done = set()
    it = ifcopenshell.geom.iterator(settings, model, multiprocessing.cpu_count())
    if it.initialize():
        while True:
            done.add(it.get().id)
            if not it.next():
                break
    failed = [p for i, p in wanted.items() if i not in done]
    return len(done), failed


def check(path: str) -> bool:
    model = ifcopenshell.open(path)
    issues = validate(model)
    ok_count, failed = triangulate(model)
    print(f"{path} ({model.schema}): {len(issues)} validation issues, "
          f"{ok_count} triangulated, {len(failed)} failed")
    for s in issues[:20]:
        print("  issue:", s.get("message", s))
    for p in failed[:20]:
        print(f"  no geometry: #{p.id()} {p.is_a()} {p.Name!r}")
    return not issues and not failed


def main():
    ap = argparse.ArgumentParser(description="Validate and triangulate IFC models")
    ap.add_argument("command", choices=["check"])
    ap.add_argument("files", nargs="+")
    a = ap.parse_args()
    results = [check(f) for f in a.files]
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()


SERVICES = ("IfcPipeSegment", "IfcDuctSegment", "IfcCableCarrierSegment", "IfcCableSegment")
HOSTS = ("IfcWall", "IfcSlab", "IfcRoof", "IfcCovering")


def _axes(model, el, scale):
    """A service segment's swept-disk axes in world coordinates: [(points (n, 3), radius)]."""
    import ifcopenshell.util.placement as up
    import numpy as np

    out = []
    M = up.get_local_placement(el.ObjectPlacement) if el.ObjectPlacement else np.eye(4)
    M[:3, 3] *= scale
    for rep in (el.Representation.Representations if el.Representation else []):
        for it in rep.Items:
            if not it.is_a("IfcSweptDiskSolid"):
                continue
            c = it.Directrix
            if c.is_a("IfcPolyline"):
                P = np.array([list(p.Coordinates) for p in c.Points], float)
            elif c.is_a("IfcIndexedPolyCurve"):
                P = np.array([list(p) for p in c.Points.CoordList], float)
            else:
                continue
            P = (M[:3, :3] @ (P * scale).T).T + M[:3, 3]
            out.append((P, float(it.Radius) * scale))
    return out


def _hits(o, d, tri):
    """Parameters t along o + t d where the line crosses the triangles (Moller-Trumbore, vectorised)."""
    import numpy as np

    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    e1, e2 = b - a, c - a
    p = np.cross(d, e2)
    det = (e1 * p).sum(1)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = o - a
    u = (s * p).sum(1) * inv
    q = np.cross(s, e1)
    v = (q * d).sum(1) * inv
    t = (e2 * q).sum(1) * inv
    m = ok & (u >= 0) & (v >= 0) & (u + v <= 1)
    return np.sort(t[m])


def penetrations(model, clearance: float = 0.01) -> list[dict]:
    """Where services (pipes, ducts, conduits, cables drawn as swept disks) pass through walls, slabs, roofs
    and coverings: [{service, host, start, end (world points), radius}], from each axis against each host's
    triangulated body (an interval between two crossings is inside; parity decides whether an end is). `kind` is
    "penetration" when the service runs across the host's thin direction, "embedded" when it runs along inside
    it (a radiant loop in a screed)."""
    import multiprocessing
    import numpy as np
    import ifcopenshell.util.unit as un

    scale = un.calculate_unit_scale(model)
    s = ifcopenshell.geom.settings()
    s.set("use-world-coords", True)
    hosts = []
    it = ifcopenshell.geom.iterator(s, model, multiprocessing.cpu_count(), include=[e for c in HOSTS for e in model.by_type(c)])
    if it.initialize():
        while True:
            sh = it.get()
            v = np.array(sh.geometry.verts, float).reshape(-1, 3)
            f = np.array(sh.geometry.faces, int).reshape(-1, 3)
            hosts.append((model.by_id(sh.id), v[f], v.min(0), v.max(0)))
            if not it.next():
                break
    out = []
    for cls in SERVICES:
        for el in model.by_type(cls):
            for P, r in _axes(model, el, scale):
                for a, b in zip(P, P[1:]):
                    d = b - a
                    L = float(np.linalg.norm(d))
                    if L < 1e-9:
                        continue
                    lo, hi = np.minimum(a, b) - r, np.maximum(a, b) + r
                    for host, tri, hlo, hhi in hosts:
                        if (hi < hlo).any() or (lo > hhi).any():
                            continue
                        t = _hits(a, d, tri)
                        before = int((t < 0).sum())                         # crossings before the start
                        inside = before % 2 == 1
                        ts = [0.0] + [x for x in t if 0 < x < 1] + [1.0]
                        for i in range(len(ts) - 1):
                            state = inside if i == 0 else (inside ^ (i % 2 == 1))
                            if state and (ts[i + 1] - ts[i]) * L > 1e-3:
                                # across the host's thin direction (through a slab, across a wall) it is a
                                # penetration; along it (a radiant loop in a screed, a cable in a wall) embedded
                                ext = hhi - hlo
                                thin = int(np.argmin(ext))
                                across = abs(d[thin]) / L > 0.5
                                out.append({"service": el, "host": host, "start": a + d * ts[i], "end": a + d * ts[i + 1],
                                            "radius": r + clearance, "kind": "penetration" if across else "embedded"})
    return out


def add_penetrations(model, clearance: float = 0.01) -> int:
    """An IfcOpeningElement (a round hole `clearance` wider than the service, a little longer than the host is
    thick) wherever a service passes through a wall, slab, roof or covering, voiding that host. Returns how many."""
    import numpy as np
    import ifcopenshell.api.feature
    import ifcopenshell.api.geometry
    import ifcopenshell.api.root
    import ifcopenshell.util.unit as un

    scale = un.calculate_unit_scale(model)
    ctx = next(c for c in model.by_type("IfcGeometricRepresentationSubContext") if c.ContextIdentifier == "Body")
    n = 0
    for p in penetrations(model, clearance):
        if p["kind"] != "penetration":
            continue
        a, b = p["start"], p["end"]
        d = (b - a) / np.linalg.norm(b - a)
        a, b = a - d * 0.01, b + d * 0.01                      # through the faces, not flush with them
        ref = np.cross(d, [0, 0, 1]) if abs(d[2]) < 0.9 else np.array([1.0, 0, 0])
        ref /= np.linalg.norm(ref)
        f = model
        pos = f.createIfcAxis2Placement3D(f.createIfcCartesianPoint(tuple(float(x) / scale for x in a)),
                                          f.createIfcDirection(tuple(float(x) for x in d)),
                                          f.createIfcDirection(tuple(float(x) for x in ref)))
        prof = f.createIfcCircleProfileDef("AREA", None, None, p["radius"] / scale)
        solid = f.createIfcExtrudedAreaSolid(prof, pos, f.createIfcDirection((0.0, 0.0, 1.0)),
                                             float(np.linalg.norm(b - a)) / scale)
        op = ifcopenshell.api.root.create_entity(model, ifc_class="IfcOpeningElement",
                                                 name=f"Penetration: {p['service'].Name} through {p['host'].Name}")
        ifcopenshell.api.geometry.edit_object_placement(model, product=op)
        ifcopenshell.api.geometry.assign_representation(
            model, product=op, representation=f.createIfcShapeRepresentation(ctx, "Body", "SweptSolid", [solid]))
        ifcopenshell.api.feature.add_feature(model, feature=op, element=p["host"])
        n += 1
    return n


PARTS = "IfcElement, ! IfcWall, ! IfcSlab, ! IfcOpeningElement, ! IfcMechanicalFastener"


def clashes(path, selector: str = PARTS, depth: float = 0.0005) -> list[dict]:
    """Parts that run into each other, by IfcClash on one model: intersections deeper than `depth` (m), so
    parts that only touch pass. The default selector leaves out the room (walls, slabs), openings and fasteners
    (an anchor passes through its bracket's hole by design, closer than triangulated circles keep). Each clash:
    a_global_id, b_global_id, a_name, b_name, type, distance. The report goes next to the model (.clash.json)."""
    import logging

    import ifcclash.ifcclash as ic

    s = ic.ClashSettings()
    s.output = str(Path(path).with_suffix(".clash.json"))
    s.logger = logging.getLogger("ifcclash")
    c = ic.Clasher(s)
    side = [{"file": str(path), "mode": "i", "selector": selector}]
    c.clash_sets = [{"name": "parts", "mode": "intersection", "tolerance": depth, "check_all": True, "a": side, "b": side}]
    c.clash()
    return list(c.clash_sets[0].get("clashes", {}).values())

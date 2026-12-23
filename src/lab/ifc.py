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


QTO = {  # class -> its IFC4 base quantity set
    "IfcWall": "Qto_WallBaseQuantities", "IfcSlab": "Qto_SlabBaseQuantities", "IfcSpace": "Qto_SpaceBaseQuantities",
    "IfcDoor": "Qto_DoorBaseQuantities", "IfcWindow": "Qto_WindowBaseQuantities", "IfcBeam": "Qto_BeamBaseQuantities",
    "IfcMember": "Qto_MemberBaseQuantities", "IfcColumn": "Qto_ColumnBaseQuantities", "IfcPlate": "Qto_PlateBaseQuantities",
    "IfcCovering": "Qto_CoveringBaseQuantities",
}


def add_base_quantities(model) -> dict[str, int]:
    """Base quantities (IFC4 Qto_*BaseQuantities) for walls, slabs, spaces, doors, windows, beams, members,
    columns, plates and coverings, measured from each element's triangulated body: lengths along its own axes
    (the longer horizontal one is the length), the volume and areas of the mesh (net of openings, as the body
    is cut), gross values from the extents. Units are the model's. Returns how many sets per class."""
    import ifcopenshell.api.pset
    import ifcopenshell.util.shape as us
    import numpy as np

    s = ifcopenshell.geom.settings()
    done: dict[str, int] = {}
    for cls, qto in QTO.items():
        for e in model.by_type(cls):
            if not e.Representation or any(q.RelatingPropertyDefinition.Name == qto for q in getattr(e, "IsDefinedBy", [])
                                           if q.is_a("IfcRelDefinesByProperties")):
                continue
            try:
                g = ifcopenshell.geom.create_shape(s, e).geometry
            except Exception:
                continue
            v = np.array(g.verts, float).reshape(-1, 3)
            if not len(v):
                continue
            dx, dy, dz = v.max(axis=0) - v.min(axis=0)
            L, W = max(dx, dy), min(dx, dy)
            vol = float(us.get_volume(g))
            foot = float(us.get_footprint_area(g))
            r = lambda x: round(float(x), 4)  # noqa: E731
            if cls == "IfcWall":
                q = {"Length": r(L), "Width": r(W), "Height": r(dz), "GrossFootprintArea": r(L * W), "NetFootprintArea": r(foot),
                     "GrossSideArea": r(L * dz), "NetSideArea": r(us.get_max_side_area(g)), "GrossVolume": r(L * W * dz), "NetVolume": r(vol)}
            elif cls == "IfcSlab":
                q = {"Length": r(L), "Width": r(W), "Depth": r(dz), "Perimeter": r(us.get_footprint_perimeter(g)),
                     "GrossArea": r(foot), "NetArea": r(foot), "GrossVolume": r(vol), "NetVolume": r(vol)}
            elif cls == "IfcSpace":
                q = {"Height": r(dz), "NetFloorArea": r(foot), "GrossFloorArea": r(foot),
                     "NetPerimeter": r(us.get_footprint_perimeter(g)), "GrossVolume": r(vol), "NetVolume": r(vol)}
            elif cls in ("IfcDoor", "IfcWindow"):
                w = float(e.OverallWidth or L)
                h = float(e.OverallHeight or dz)
                q = {"Width": r(w), "Height": r(h), "Perimeter": r(2 * (w + h)), "Area": r(w * h)}
            elif cls in ("IfcBeam", "IfcMember", "IfcColumn"):
                length = max(dx, dy, dz)
                q = {"Length": r(length), "CrossSectionArea": r(vol / length if length else 0),
                     "OuterSurfaceArea": r(us.get_outer_surface_area(g)), "GrossVolume": r(vol), "NetVolume": r(vol)}
            elif cls == "IfcPlate":
                t = min(dx, dy, dz)
                area = vol / t if t else 0
                q = {"Width": r(t), "GrossArea": r(area), "NetArea": r(area), "GrossVolume": r(vol), "NetVolume": r(vol)}
            else:  # IfcCovering
                q = {"Width": r(dz), "GrossArea": r(foot), "NetArea": r(foot)}
            qs = ifcopenshell.api.pset.add_qto(model, product=e, name=qto)
            ifcopenshell.api.pset.edit_qto(model, qto=qs, properties=q)
            done[cls] = done.get(cls, 0) + 1
    return done

"""Write furniture as IFC4: boards as boxes, shaped parts as extruded profiles (a bent bracket, a lid with a
rounded edge and a finger grip), fittings as cylinders and profiles, drilled holes and pockets as openings
(IfcOpeningElement voiding the part, as a door voids a wall: every viewer cuts them).

Positions come in millimetres in the project's coordinates (x along the wall, y out of the wall,
z up) and are written in metres. That project frame is left-handed (seen from the room: x right,
y towards you, z up), and IFC is right-handed, so y is written negated: in the IFC the room lies
towards -y. Without that every viewer shows the model mirrored (found 2026-12-19). The recorded
`elements` (drawings, the workbench) stay in project coordinates. Every element gets a stable GlobalId from its key, and bought
items carry the product data (maker, spec, supplier, price) as property sets, so the model is
also the shopping list.
"""

import uuid
from pathlib import Path

import numpy as np
import ifcopenshell
import ifcopenshell.api as api
import ifcopenshell.api.aggregate  # noqa: F401  (submodules must be imported explicitly)
import ifcopenshell.api.context  # noqa: F401
import ifcopenshell.api.feature  # noqa: F401
import ifcopenshell.api.geometry  # noqa: F401
import ifcopenshell.api.group  # noqa: F401
import ifcopenshell.api.material  # noqa: F401
import ifcopenshell.api.project  # noqa: F401
import ifcopenshell.api.pset  # noqa: F401
import ifcopenshell.api.root  # noqa: F401
import ifcopenshell.api.spatial  # noqa: F401
import ifcopenshell.api.style  # noqa: F401
import ifcopenshell.api.unit  # noqa: F401

from lab.ifc import stable_guid, stamp_guids

from .model import Product


class FurnitureModel:
    def __init__(self, project: str, namespace: uuid.UUID, description: str = ""):
        self.ns = namespace
        f = self.f = api.project.create_file(version="IFC4")
        p = api.root.create_entity(f, ifc_class="IfcProject", name=project)
        p.GlobalId = self.gid("project")
        p.Description = description or None
        api.unit.assign_unit(f, length={"is_metric": True, "raw": "METERS"})
        model = api.context.add_context(f, context_type="Model")
        self.body = api.context.add_context(f, context_type="Model", context_identifier="Body",
                                            target_view="MODEL_VIEW", parent=model)
        site = api.root.create_entity(f, ifc_class="IfcSite", name="Site")
        bldg = api.root.create_entity(f, ifc_class="IfcBuilding", name="Building")
        self.storey = api.root.create_entity(f, ifc_class="IfcBuildingStorey", name="Storey")
        for el, key in [(site, "site"), (bldg, "building"), (self.storey, "storey")]:
            el.GlobalId = self.gid(key)
            api.geometry.edit_object_placement(f, product=el, matrix=np.eye(4))
        self.storey.Elevation = 0.0
        api.aggregate.assign_object(f, products=[site], relating_object=p)
        api.aggregate.assign_object(f, products=[bldg], relating_object=site)
        api.aggregate.assign_object(f, products=[self.storey], relating_object=bldg)
        self.mats: dict[str, tuple] = {}
        # what was written, in mm and project coordinates, for drawings and the workbench app:
        # one dict per element (guid, key, name, ifc_class, tag, material, shapes)
        self.elements: list[dict] = []
        self.groups: dict[str, object] = {}
        self._shapes: dict[int, dict] = {}
        self._voids: dict[int, list] = {}           # item id -> the solids to take out of it (openings)

    def gid(self, key: str) -> str:
        return stable_guid(self.ns, key)

    def material(self, key: str, name: str, category: str, rgb: tuple[float, float, float],
                 transparency: float = 0.0):
        mat = api.material.add_material(self.f, name=name, category=category)
        st = api.style.add_style(self.f, name=name)
        api.style.add_surface_style(self.f, style=st, ifc_class="IfcSurfaceStyleShading", attributes={
            "SurfaceColour": {"Name": None, "Red": rgb[0], "Green": rgb[1], "Blue": rgb[2]},
            "Transparency": float(transparency)})
        self.mats[key] = (mat, st)

    def group(self, key: str, name: str, description: str = ""):
        """A sub-project (IfcGroup): elements built with part=key are assigned to it."""
        g = api.group.add_group(self.f, name=name, description=description or None)
        g.GlobalId = self.gid(f"group/{key}")
        self.groups[key] = g
        return g

    # ---------------------------------------------------------------- geometry items (mm in, m out)
    def _pt(self, *v):
        return self.f.createIfcCartesianPoint(tuple(float(a) / 1000 for a in v))

    def _dir(self, *v):
        return self.f.createIfcDirection(tuple(float(a) for a in v))

    def box(self, origin, size):
        """Axis-aligned box from its min corner and (dx, dy, dz), project coordinates."""
        (x, y, z), (dx, dy, dz) = origin, size
        prof = self.f.createIfcRectangleProfileDef(
            "AREA", None, self.f.createIfcAxis2Placement2D(
                self.f.createIfcCartesianPoint((dx / 2000, dy / 2000)), None), dx / 1000, dy / 1000)
        pos = self.f.createIfcAxis2Placement3D(self._pt(x, -(y + dy), z), None, None)   # y mirrored: see above
        item = self.f.createIfcExtrudedAreaSolid(prof, pos, self._dir(0, 0, 1), dz / 1000)
        self._shapes[item.id()] = {"min": [x, y, z], "size": [dx, dy, dz]}
        return item

    def cylinder_into_wall(self, at, diameter, length):
        """Cylinder from `at` (on the wall-side face) running into the wall (project -y, IFC +y)."""
        prof = self.f.createIfcCircleProfileDef("AREA", None, None, diameter / 2000)
        ax, ay, az = at
        pos = self.f.createIfcAxis2Placement3D(self._pt(ax, -ay, az), self._dir(0, 1, 0), self._dir(1, 0, 0))
        item = self.f.createIfcExtrudedAreaSolid(prof, pos, self._dir(0, 0, 1), length / 1000)
        x, y, z = at
        r = diameter / 2                       # recorded as its bounding box
        self._shapes[item.id()] = {"min": [x - r, y - length, z - r], "size": [diameter, length, diameter],
                                   "kind": "cylinder"}
        return item

    # planes for profiles: the profile's 2D axes in project coordinates, the extrusion axis, and how they are
    # written (IFC placement axis and reference direction; y is mirrored, see the module's docstring)
    _PLANES = {
        "yz": {"along": 0, "axis": (1, 0, 0), "ref": (0, 1, 0), "to2d": lambda a, b: (-a, b)},
        "xz": {"along": 1, "axis": (0, -1, 0), "ref": (1, 0, 0), "to2d": lambda a, b: (a, b)},
        "xy": {"along": 2, "axis": (0, 0, 1), "ref": (1, 0, 0), "to2d": lambda a, b: (a, -b)},
    }

    def profile(self, plane: str, pts, start: float, length: float):
        """A prism: the closed polygon `pts` (mm, in the plane's two project axes: (y, z) for "yz", (x, z) for
        "xz", (x, y) for "xy") extruded `length` along the third axis from `start` (a coordinate on it)."""
        pl = self._PLANES[plane]
        q = [pl["to2d"](a, b) for a, b in pts]
        line = self.f.createIfcPolyline([self.f.createIfcCartesianPoint((a / 1000, b / 1000)) for a, b in q + q[:1]])
        prof = self.f.createIfcArbitraryClosedProfileDef("AREA", None, line)
        loc = [0.0, 0.0, 0.0]
        loc[pl["along"]] = start if pl["along"] != 1 else -start
        pos = self.f.createIfcAxis2Placement3D(self._pt(*loc), self._dir(*pl["axis"]), self._dir(*pl["ref"]))
        item = self.f.createIfcExtrudedAreaSolid(prof, pos, self._dir(0, 0, 1), length / 1000)
        self._shapes[item.id()] = _profile_box(plane, pts, start, length)
        return item

    def cylinder(self, axis: str, start, diameter: float, length: float):
        """A cylinder along the project axis "x", "y" or "z" (positive direction) from the centre of its start
        face `start`."""
        x, y, z = start
        d = {"x": ((1, 0, 0), (0, 1, 0)), "y": ((0, -1, 0), (1, 0, 0)), "z": ((0, 0, 1), (1, 0, 0))}[axis]
        prof = self.f.createIfcCircleProfileDef("AREA", None, None, diameter / 2000)
        pos = self.f.createIfcAxis2Placement3D(self._pt(x, -y, z), self._dir(*d[0]), self._dir(*d[1]))
        item = self.f.createIfcExtrudedAreaSolid(prof, pos, self._dir(0, 0, 1), length / 1000)
        self._shapes[item.id()] = _cylinder_box(axis, start, diameter, length)
        return item

    def subtract(self, item, tools):
        """`item` with the `tools` taken out (drilled holes, a hinge cup's bore, a finger pocket): each tool
        becomes an IfcOpeningElement that voids the element the item goes into."""
        self._voids.setdefault(item.id(), []).extend(tools)
        return item

    # ---------------------------------------------------------------- elements
    def element(self, ifc_class, name, key, items, mat, predefined=None, tag=None, product: Product | None = None,
                part: str | None = None):
        el = api.root.create_entity(self.f, ifc_class=ifc_class, name=name, predefined_type=predefined)
        el.GlobalId = self.gid(key)
        if tag:
            el.Tag = tag
        api.spatial.assign_container(self.f, products=[el], relating_structure=self.storey)
        api.geometry.edit_object_placement(self.f, product=el, matrix=np.eye(4))
        rep = self.f.createIfcShapeRepresentation(self.body, "Body", "SweptSolid", items)
        api.geometry.assign_representation(self.f, product=el, representation=rep)
        api.style.assign_representation_styles(self.f, shape_representation=rep, styles=[self.mats[mat][1]])
        api.material.assign_material(self.f, products=[el], type="IfcMaterial", material=self.mats[mat][0])
        if product:
            self.product_psets(el, product)
        if part:
            api.group.assign_group(self.f, products=[el], group=self.groups[part])
        n = 0
        for i in items:
            for t in self._voids.pop(i.id(), []):
                n += 1
                op = api.root.create_entity(self.f, ifc_class="IfcOpeningElement", name=f"{name}, hole {n}")
                op.GlobalId = self.gid(f"{key}/hole/{n}")
                api.geometry.edit_object_placement(self.f, product=op, matrix=np.eye(4))
                orep = self.f.createIfcShapeRepresentation(self.body, "Body", "SweptSolid", [t])
                api.geometry.assign_representation(self.f, product=op, representation=orep)
                api.feature.add_feature(self.f, feature=op, element=el)
        self.elements.append({"guid": el.GlobalId, "key": key, "name": name, "ifc_class": ifc_class,
                              "tag": tag, "material": mat, "product": product, "part": part,
                              "shapes": [self._shapes[i.id()] for i in items if i.id() in self._shapes]})
        return el

    def product_psets(self, el, product: Product):
        ps = api.pset.add_pset(self.f, product=el, name="Pset_ManufacturerTypeInformation")
        api.pset.edit_pset(self.f, pset=ps, properties={"Manufacturer": product.brand, "ModelLabel": product.name,
                                                        "ModelReference": product.spec})
        ps = api.pset.add_pset(self.f, product=el, name="Lab_Purchase")
        props = {"Supplier": product.supplier, "Unit": product.unit, "PriceStatus": product.price_status,
                 "PriceDate": product.price_date}
        if product.price is not None:
            props["PriceEUR"] = float(product.price)
        if product.url:
            props["SourceURL"] = product.url
        api.pset.edit_pset(self.f, pset=ps, properties=props)

    def write(self, path: Path) -> None:
        # relationships and property sets get stable ids too (the elements' come from their keys), so the same
        # build writes the same file
        stamp_guids(self.f, self.ns, keep=lambda e: not (e.is_a("IfcRelationship") or e.is_a("IfcPropertyDefinition")))
        path.parent.mkdir(parents=True, exist_ok=True)
        self.f.write(str(path))


class ShapeRecorder:
    """Stands in for FurnitureModel where only the elements' shapes are wanted: the same `material`, `group`,
    `box`, `profile`, `cylinder`, `cylinder_into_wall`, `subtract` and `element` calls, no IFC. A build script's
    element code runs against it in milliseconds, so the workbench can ask "what moves if this input changes"
    (`lab.workbench.handles`) and the build can look for parts that run into each other (`lab.furniture.clash`).
    Each shape is its bounding box (`min`, `size`) plus the exact primitive (`kind` and its parameters, and the
    `holes` taken out of it)."""

    def __init__(self, *_args, **_kwargs):
        self.shapes: dict[str, list[dict]] = {}
        self.elements: list[dict] = []

    def material(self, *_args, **_kwargs):
        pass

    def group(self, *_args, **_kwargs):
        pass

    def box(self, origin, size):
        return {"min": list(origin), "size": list(size), "kind": "box"}

    def cylinder_into_wall(self, at, diameter, length):
        x, y, z = at
        return self.cylinder("y", (x, y - length, z), diameter, length)

    def profile(self, plane, pts, start, length):
        return {**_profile_box(plane, pts, start, length), "kind": "prism", "plane": plane,
                "pts": [tuple(p) for p in pts], "start": start, "length": length}

    def cylinder(self, axis, start, diameter, length):
        return {**_cylinder_box(axis, start, diameter, length), "kind": "cyl", "axis": axis,
                "start": list(start), "d": diameter, "length": length}

    def subtract(self, item, tools):
        return {**item, "holes": list(item.get("holes", [])) + list(tools)}

    def element(self, ifc_class, name, key, items, mat, **_kwargs):
        self.shapes[key] = list(items)
        self.elements.append({"key": key, "name": name, "material": mat, "shapes": list(items)})
        return None

    def write(self, _path) -> None:
        pass


def _profile_box(plane: str, pts, start: float, length: float) -> dict:
    """The bounding box of an extruded profile, as a recorded shape (mm, project coordinates)."""
    a = [p[0] for p in pts]
    b = [p[1] for p in pts]
    lo, hi = [0.0] * 3, [0.0] * 3
    i, j, k = {"yz": (1, 2, 0), "xz": (0, 2, 1), "xy": (0, 1, 2)}[plane]
    lo[i], hi[i], lo[j], hi[j] = min(a), max(a), min(b), max(b)
    lo[k], hi[k] = start, start + length
    return {"min": lo, "size": [h - m for h, m in zip(hi, lo)]}


def _cylinder_box(axis: str, start, diameter: float, length: float) -> dict:
    r = diameter / 2
    lo = [c - r for c in start]
    size = [diameter] * 3
    k = "xyz".index(axis)
    lo[k] = start[k]
    size[k] = length
    return {"min": lo, "size": size}

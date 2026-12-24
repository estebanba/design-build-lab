"""Commit a Blender rig to the IFC open in Bonsai. Runs inside Blender (Bonsai's IfcOpenShell), sent over MCP.

The rules of a design live in Blender, as drivers: a controller object carries the parameters, and drivers on
each IFC part set custom properties that say what the part should be. This module knows nothing about any
design; it only writes those properties into the IFC:

- `rig_size` (x, y, z in mm, driven): the size of the part's extruded rectangle (profile x, y; extrusion z).
  The profile is edited in place, so the part stays an IfcExtrudedAreaSolid with an IfcRectangleProfileDef.
- the object's location and rotation (driven like any Blender property): written as its IFC placement.
- `rig_count` (driven) with `rig_step` (x, y, z in mm, driven) and `rig_method` ("OFFSET": the step between
  copies; "DISTRIBUTE": the whole span from the first copy to the last): a Bonsai array of the part, stored in
  the IFC (BBIM_Array) and regenerated keeping its children's GlobalIds. Its copies take the part's size.

Usage, in Blender:  exec(open(<this file>).read()); print(commit())
"""

import json

import bpy
import ifcopenshell.api
import ifcopenshell.util.element
import ifcopenshell.util.unit

import bonsai.tool as tool


def _profile(element):
    """The extruded rectangle of a part's body: (solid, profile), or (None, None)."""
    for rep in element.Representation.Representations if element.Representation else []:
        if rep.RepresentationIdentifier != "Body":
            continue
        for item in rep.Items:
            if item.is_a("IfcExtrudedAreaSolid") and item.SweptArea.is_a("IfcRectangleProfileDef"):
                return item, item.SweptArea
    return None, None


def _set_size(element, size_mm, scale) -> bool:
    """Writes a part's size into its extruded rectangle; True when it changed."""
    solid, prof = _profile(element)
    if solid is None:
        return False
    x, y, z = (v / 1000 / scale for v in size_mm)
    if (abs(prof.XDim - x), abs(prof.YDim - y), abs(solid.Depth - z)) < (1e-6, 1e-6, 1e-6):
        return False
    prof.XDim, prof.YDim, solid.Depth = x, y, z
    if prof.Position:
        prof.Position.Location.Coordinates = (x / 2, y / 2)
    return True


def _reload(obj, element):
    """Shows the edited IFC body in Blender again."""
    tool.Geometry.reload_representation(obj)


def _array_children(f) -> set[str]:
    """GlobalIds of every array copy: they belong to their array, which places them."""
    out = set()
    for pset in f.by_type("IfcPropertySet"):
        if pset.Name != "BBIM_Array":
            continue
        data = next((p.NominalValue.wrappedValue for p in pset.HasProperties if p.Name == "Data" and p.NominalValue), None)
        if data:
            for layer in json.loads(data):
                out.update(layer.get("children", []))
    return out


def _unrig(obj):
    """An array copy is a duplicate of its parent, drivers and all: take the rig off it."""
    if obj.animation_data:
        obj.animation_data_clear()
    for k in ("rig_size", "rig_count", "rig_step", "rig_method"):
        if k in obj:
            del obj[k]


def commit() -> dict:
    f = tool.Ifc.get()
    scale = ifcopenshell.util.unit.calculate_unit_scale(f)
    copies = _array_children(f)
    for g in copies:
        cobj = tool.Ifc.get_object(f.by_guid(g))
        if cobj is not None:
            _unrig(cobj)
    # evaluate the drivers first: a parameter set from Python (or over MCP) doesn't tag them as a panel edit does
    for o in bpy.data.objects:                            # the controller too: its parameters changed
        o.update_tag()
    bpy.context.scene.frame_set(bpy.context.scene.frame_current)
    bpy.context.view_layer.update()
    sized, placed, arrays = [], [], []
    rigged = [o for o in bpy.data.objects if tool.Ifc.get_entity(o) and tool.Ifc.get_entity(o).GlobalId not in copies
              and ("rig_size" in o or "rig_count" in o or o.animation_data)]
    for obj in rigged:
        el = tool.Ifc.get_entity(obj)
        if "rig_size" in obj and _set_size(el, list(obj["rig_size"]), scale):
            _reload(obj, el)
            sized.append(obj.name)
        bpy.ops.bim.edit_object_placement(obj=obj.name)
        placed.append(obj.name)
    for obj in rigged:
        if "rig_count" not in obj:
            continue
        el = tool.Ifc.get_entity(obj)
        count = max(1, int(round(obj["rig_count"])))
        step = [float(v) for v in obj.get("rig_step", (0, 0, 0))]
        pset = ifcopenshell.util.element.get_pset(el, "BBIM_Array")
        layers = json.loads(pset["Data"]) if pset and pset.get("Data") else [
            {"children": [], "count": 1, "x": 0.0, "y": 0.0, "z": 0.0, "use_local_space": False,
             "method": "OFFSET", "sync_children": True}]
        layer = layers[0]
        layer.update(count=count, x=step[0], y=step[1], z=step[2], method=obj.get("rig_method", "OFFSET"))
        if not pset:
            ifcopenshell.api.pset.edit_pset(f, pset=ifcopenshell.api.pset.add_pset(f, product=el, name="BBIM_Array"),
                                            properties={"Parent": el.GlobalId, "Data": json.dumps(layers)})
        tool.Model.regenerate_array(obj, layers)
        pset = ifcopenshell.util.element.get_pset(el, "BBIM_Array")
        children = json.loads(pset["Data"])[0]["children"] if pset else []
        for g in children:                                # new copies came with the parent's drivers too
            cobj = tool.Ifc.get_object(f.by_guid(g))
            if cobj is not None:
                _unrig(cobj)
        tool.Model.regenerate_array(obj, json.loads(pset["Data"]) if pset else layers)   # place them, rig-free
        # the copies take the part's size (Bonsai duplicates new ones from it; older ones keep theirs otherwise)
        for g in children:
            child = f.by_guid(g)
            cobj = tool.Ifc.get_object(child)
            if cobj is not None and "rig_size" in obj and _set_size(child, list(obj["rig_size"]), scale):
                _reload(cobj, child)
        arrays.append({"part": obj.name, "count": count, "children": len(children)})
    return {"sized": sized, "placed": len(placed), "arrays": arrays}

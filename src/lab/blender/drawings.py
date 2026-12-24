"""A standard set of drawings for the IFC open in Bonsai, made by Bonsai. Runs inside Blender, sent over MCP.

Bonsai draws (`bim.add_drawing`, `bim.create_drawing`); this only chooses which drawings and fits their frames,
since Bonsai starts every drawing as a 50 x 50 m frame at the origin:

- a plan of each storey with elements, cut 1.1 m above its floor (Bonsai's default height), looking down to it;
- two sections through the middle of the model, one each way (Bonsai's NORTH and EAST);
- frames around the building's walls, slabs, roofs and columns (else every element), 1 m margin;
- scale 1:50 for a model up to 15 m across, else 1:100.

`setup()` adds them only when the model has no drawings yet, so drawings set up by hand are never touched.
`make()` has Bonsai draw every drawing of the model into `drawings/` next to the IFC. Save the IFC after
`setup()` to keep the drawings in it.

Usage, in Blender:  exec(open(<this file>).read()); print(setup()); print(make())
"""

import bpy
import ifcopenshell.api
import ifcopenshell.util.element
import mathutils

import bonsai.tool as tool

MARGIN = 1.0                       # m around the model in each frame
CORE = {"IfcWall", "IfcWallStandardCase", "IfcSlab", "IfcRoof", "IfcColumn", "IfcCurtainWall"}


def _drawings(f):
    return [a for a in f.by_type("IfcAnnotation") if a.ObjectType == "DRAWING"]


def _box(objs):
    pts = [o.matrix_world @ mathutils.Vector(c) for o in objs for c in o.bound_box]
    lo = mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def _fit(drawing, width, height, depth, location=None):
    """Sets a drawing's frame (m) and writes it into the IFC, as the camera panel does."""
    obj = tool.Ifc.get_object(drawing)
    cam = obj.data
    if location is not None:
        obj.location = location
    cam.BIMCameraProperties.width, cam.BIMCameraProperties.height = width, height
    cam.clip_end = depth
    bpy.ops.bim.update_representation(obj=obj.name, ifc_representation_class="")


def _set_scale(f, drawing, scale):
    pset = ifcopenshell.util.element.get_pset(drawing, "EPset_Drawing")
    ifcopenshell.api.pset.edit_pset(f, pset=f.by_id(pset["id"]),
                                    properties={"Scale": f"1/{scale}", "HumanScale": f"1:{scale}"})


def setup() -> dict:
    f = tool.Ifc.get()
    if _drawings(f):
        return {"added": [], "kept": [a.Name for a in _drawings(f)]}
    elements = [o for o in bpy.data.objects if o.type == "MESH" and (e := tool.Ifc.get_entity(o))
                and e.is_a("IfcElement") and not e.is_a("IfcOpeningElement") and not e.is_a("IfcVirtualElement")]
    if not elements:
        return {"added": [], "kept": [], "error": "no elements with geometry"}
    # the frame fits the building (walls, slabs, roofs, columns) when there is one: a drain run out to the
    # street or a site would make every sheet mostly empty; else every element (furniture, a bench)
    core = [o for o in elements if tool.Ifc.get_entity(o).is_a() in CORE] or elements
    lo, hi = _box(core)
    mid, size = (lo + hi) / 2, hi - lo
    scale = 50 if max(size.x, size.y) <= 15 else 100
    dp = bpy.context.scene.DocProperties
    before = {a.id() for a in _drawings(f)}

    def add(view, hint):
        dp.target_view = view
        dp.location_hint = hint
        bpy.ops.bim.add_drawing()
        return next(a for a in _drawings(f) if a.id() not in before | {d.id() for d in made})

    made = []
    storeys = sorted({ifcopenshell.util.element.get_container(tool.Ifc.get_entity(o)) for o in elements} - {None},
                     key=lambda s: s.Elevation or 0)
    for st in storeys:
        d = add("PLAN_VIEW", str(st.id()))
        obj = tool.Ifc.get_object(d)
        floor = obj.location.z - 1.1 if obj else 0
        _fit(d, size.x + 2 * MARGIN, size.y + 2 * MARGIN, obj.location.z - floor + 0.05,
             (mid.x, mid.y, obj.location.z))
        made.append(d)
    for hint, across, deep in (("NORTH", size.x, size.y), ("EAST", size.y, size.x)):
        d = add("SECTION_VIEW", hint)
        _fit(d, across + 2 * MARGIN, size.z + 2 * MARGIN, deep / 2 + MARGIN, (mid.x, mid.y, mid.z))
        made.append(d)
    for d in made:
        _set_scale(f, d, scale)
    return {"added": [d.Name for d in made], "kept": [], "scale": f"1:{scale}"}


def make() -> dict:
    f = tool.Ifc.get()
    done, failed = [], []
    for a in _drawings(f):
        try:
            bpy.ops.bim.activate_drawing(drawing=a.id(), should_view_from_camera=False)
            bpy.ops.bim.create_drawing()
            done.append(a.Name)
        except Exception as e:                      # one bad drawing shouldn't stop the others
            failed.append(f"{a.Name}: {str(e)[:160]}")
    return {"made": done, "failed": failed}

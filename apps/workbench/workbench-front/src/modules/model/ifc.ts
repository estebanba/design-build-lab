import * as THREE from "three";
import * as WebIFC from "web-ifc";
import wasmUrl from "web-ifc/web-ifc.wasm?url";
import type { Element, ElementInfo } from "../../core/types";

/** One web-ifc instance for the app, single-threaded (the threaded build needs cross-origin isolation). */
let ready: Promise<WebIFC.IfcAPI> | null = null;
export function ifcApi(): Promise<WebIFC.IfcAPI> {
  if (!ready) {
    const a = new WebIFC.IfcAPI();
    ready = a.Init((path) => (path.endsWith(".wasm") ? wasmUrl : path), true).then(() => a);
  }
  return ready;
}

export interface LoadedModel {
  group: THREE.Group;
  /** meshes per GlobalId */
  meshes: Map<string, THREE.Mesh[]>;
  elements: Element[];
  info: (guid: string) => Promise<ElementInfo | null>;
  /** what an id without geometry stands for: the parts of an aggregate (a stair's flights) or what a storey or
   * space contains, followed down to the elements that have geometry */
  parts: Map<string, string[]>;
  /** the thin edges' material: the viewer gives it the theme's ink */
  edgeMat: THREE.LineBasicMaterial;
  dispose: () => void;
}

const str = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "object" && v !== null && "value" in v) return str((v as { value: unknown }).value);
  return String(v);
};

const decimals = new Intl.NumberFormat("en", { maximumFractionDigits: 4, useGrouping: false });
/** A property value as text; a number with at most four decimals (IFC floats carry binary noise). */
const num = (v: unknown): string => {
  const inner = typeof v === "object" && v !== null && "value" in v ? (v as { value: unknown }).value : v;
  return typeof inner === "number" && Number.isFinite(inner) ? decimals.format(inner) : str(v);
};

/** Loads an IFC from the back end into three.js objects: one mesh per placed geometry, with its
 * element's GlobalId in userData, plus thin edges for a drawn look. */
export async function loadIfc(url: string, signal: AbortSignal, opts: { keepOpen?: boolean } = {}): Promise<LoadedModel> {
  const keepOpen = opts.keepOpen ?? true; // false: meshes only, the model is closed in web-ifc right away
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`model not found (${res.status})`);
  const data = new Uint8Array(await res.arrayBuffer());
  const ifc = await ifcApi();
  if (signal.aborted) throw new DOMException("aborted", "AbortError");
  const modelID = ifc.OpenModel(data, { COORDINATE_TO_ORIGIN: false });

  const group = new THREE.Group();
  const meshes = new Map<string, THREE.Mesh[]>();
  const guidOf = new Map<number, string>();
  const idOf = new Map<string, number>();
  const elements: Element[] = [];
  const mats = new Map<string, THREE.MeshLambertMaterial>();
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });

  const describe = (expressID: number): string => {
    let guid = guidOf.get(expressID);
    if (guid) return guid;
    const line = ifc.GetLine(modelID, expressID);
    guid = str(line?.GlobalId) || `#${expressID}`;
    guidOf.set(expressID, guid);
    idOf.set(guid, expressID);
    const cls = line?.constructor?.name && line.constructor.name !== "Object"
      ? line.constructor.name
      : ifc.GetNameFromTypeCode(ifc.GetLineType(modelID, expressID));
    elements.push({ guid, name: str(line?.Name) || cls, ifc_class: cls, tag: str(line?.Tag) || null });
    return guid;
  };

  ifc.StreamAllMeshes(modelID, (mesh) => {
    // a Bonsai drawing is an annotation whose body is its camera's box: it belongs on the Drawings tab, not in 3D
    if (ifc.GetLineType(modelID, mesh.expressID) === WebIFC.IFCANNOTATION) return;
    const guid = describe(mesh.expressID);
    const placed = mesh.geometries;
    for (let i = 0; i < placed.size(); i++) {
      const pg = placed.get(i);
      if (pg.geomType !== 0) continue; // triangles only
      const g = ifc.GetGeometry(modelID, pg.geometryExpressID);
      const v = ifc.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize());
      const idx = ifc.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
      const pos = new Float32Array(v.length / 2);
      const nor = new Float32Array(v.length / 2);
      for (let k = 0, j = 0; k < v.length; k += 6, j += 3) {
        pos[j] = v[k]; pos[j + 1] = v[k + 1]; pos[j + 2] = v[k + 2];
        nor[j] = v[k + 3]; nor[j + 1] = v[k + 4]; nor[j + 2] = v[k + 5];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      // copied: web-ifc's array is a view into its memory, which closing the model (or the memory growing) reuses
      geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
      g.delete();
      const c = pg.color;
      const key = `${c.x.toFixed(3)},${c.y.toFixed(3)},${c.z.toFixed(3)},${c.w.toFixed(2)}`;
      let mat = mats.get(key);
      if (!mat) {
        mat = new THREE.MeshLambertMaterial({
          color: new THREE.Color(c.x, c.y, c.z),
          transparent: c.w < 1,
          opacity: c.w,
          side: THREE.DoubleSide,
          polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
        });
        mats.set(key, mat);
      }
      const m = new THREE.Mesh(geo, mat);
      m.matrixAutoUpdate = false;
      m.matrix.fromArray(pg.flatTransformation);
      m.userData = { guid, base: mat };
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat);
      edges.raycast = () => {}; // edges are never picked
      m.add(edges);
      group.add(m);
      const list = meshes.get(guid);
      if (list) list.push(m);
      else meshes.set(guid, [m]);
    }
  });

  // aggregates and spatial containers -> their children, by GlobalId; then followed down to elements with meshes
  const children = new Map<string, string[]>();
  const gid = (id: number): string | null => {
    try {
      return str(ifc.GetLine(modelID, id)?.GlobalId) || null;
    } catch {
      return null;
    }
  };
  for (const [type, parent, kids] of [
    [WebIFC.IFCRELAGGREGATES, "RelatingObject", "RelatedObjects"],
    [WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE, "RelatingStructure", "RelatedElements"],
  ] as const) {
    const ids = ifc.GetLineIDsWithType(modelID, type);
    for (let i = 0; i < ids.size(); i++) {
      const rel = ifc.GetLine(modelID, ids.get(i)) as Record<string, any>;
      const p = rel?.[parent]?.value != null ? gid(rel[parent].value) : null;
      if (!p) continue;
      const list = children.get(p) ?? [];
      for (const k of rel[kids] ?? []) {
        const g = k?.value != null ? gid(k.value) : null;
        if (g) list.push(g);
      }
      children.set(p, list);
    }
  }
  const parts = new Map<string, string[]>();
  const down = (g: string, seen: Set<string>): string[] => {
    if (seen.has(g)) return [];
    seen.add(g);
    if (meshes.has(g)) return [g];
    return (children.get(g) ?? []).flatMap((c) => down(c, seen));
  };
  for (const g of children.keys()) if (!meshes.has(g)) parts.set(g, down(g, new Set()));

  let closed = false;
  if (!keepOpen) {
    ifc.CloseModel(modelID);
    closed = true;
  }
  const info = async (guid: string): Promise<ElementInfo | null> => {
    const id = idOf.get(guid);
    if (id == null || closed) return null; // a closed model's id may already belong to another model
    const out: ElementInfo = {};
    let line: any;
    try {
      line = ifc.GetLine(modelID, id);
    } catch {
      return null;
    }
    out["IFC attributes"] = {
      Class: elements.find((e) => e.guid === guid)?.ifc_class ?? "",
      Name: str(line?.Name),
      Description: str(line?.Description),
      ObjectType: str(line?.ObjectType),
      Tag: str(line?.Tag),
      PredefinedType: str(line?.PredefinedType),
      GlobalId: guid,
    };
    try {
      const sets = await ifc.properties.getPropertySets(modelID, id, true, true);
      for (const s of sets) {
        const name = str(s.Name) || "Properties";
        const props: Record<string, string> = {};
        for (const p of s.HasProperties ?? s.Quantities ?? []) {
          const val = p.NominalValue ?? p.LengthValue ?? p.AreaValue ?? p.VolumeValue ?? p.CountValue ?? p.WeightValue;
          props[str(p.Name)] = num(val);
        }
        out[name] = props;
      }
    } catch {
      /* no property sets */
    }
    return closed ? null : out;
  };

  return {
    group,
    meshes,
    elements,
    info,
    parts,
    edgeMat,
    dispose() {
      closed = true;
      group.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
      });
      mats.forEach((m) => m.dispose());
      edgeMat.dispose();
      try {
        ifc.CloseModel(modelID);
      } catch {
        /* already closed */
      }
    },
  };
}

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { useBuild } from "../build/state";
import { useWorkspace } from "../../app/commands";
import { useCompare } from "./state";
import { useDesign } from "../design/state";
import { useModel } from "../model/state";
import { useProject } from "../project/state";
import { buildMessage } from "../build/state";
import { CloseIcon } from "../../ui/icons";
import { loadIfc, type LoadedModel } from "../model/ifc"; // this panel is itself loaded on demand (App)
import { fitCamera, visibleBox, type ViewName } from "../views/viewer3d/fit";
import type { BuildResult, CompareItem, Param, Values } from "../../core/types";
import { summaryValue } from "../../core/format";

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";
const dark = () =>
  document.documentElement.matches("[data-theme=dark]") ||
  (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);

interface Cam { camera: THREE.PerspectiveCamera; controls: OrbitControls; render: () => void; box: () => THREE.Box3 | null }

/** One camera for every column: orbiting one view turns them all, so the options are seen the same way. */
class CameraSync {
  views = new Set<Cam>();
  private busy = false;
  /** the user orbited, panned or zoomed: models arriving later keep the camera where it is */
  touched = false;
  add(v: Cam) {
    this.views.add(v);
    return () => this.views.delete(v);
  }
  /** a view moved: copy its camera to the others */
  moved(from: Cam) {
    if (this.busy) return;
    this.busy = true;
    for (const v of this.views) {
      if (v === from) continue;
      v.camera.position.copy(from.camera.position);
      v.camera.near = from.camera.near;
      v.camera.far = from.camera.far;
      v.camera.updateProjectionMatrix();
      v.controls.target.copy(from.controls.target);
      v.controls.update();
      v.render();
    }
    this.busy = false;
  }
  /** fit all to the union of what they show, from the same direction */
  fit(view: ViewName = "iso") {
    const box = new THREE.Box3();
    for (const v of this.views) {
      const b = v.box();
      if (b) box.union(b);
    }
    if (box.isEmpty()) return;
    const first = [...this.views].sort((a, b) => a.camera.aspect - b.camera.aspect)[0]; // the narrowest decides
    this.busy = true;
    fitCamera(first.camera, first.controls, box, view);
    this.busy = false;
    first.render();
    this.moved(first);
  }
  /** a model arrived: fit all of them again (the union grows) until the user takes the camera; then the new
   * view joins the others' camera (it fitted only to whatever loaded first: review E 2.12) */
  loaded(v: Cam) {
    if (!this.touched) this.fit();
    else {
      const other = [...this.views].find((x) => x !== v);
      if (other) this.moved(other);
    }
  }
  reset() {
    this.touched = false;
  }
}

/** A small 3D view of one build's model, its hidden sub-projects left out; the camera follows the others. */
function MiniViewer({ url, partOf, hidden, sync, label }: { url: string | null; partOf: Map<string, string>; hidden: string[]; sync: CameraSync; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const cam = useRef<(Cam & { scene: THREE.Scene }) | null>(null);
  const model = useRef<LoadedModel | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error" | "lost">("loading");

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("role", "img");
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(3, 6, 4);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 2000);
    camera.position.set(4, 3, 5);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    let frame = 0;
    const render = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        renderer.render(scene, camera);
      });
    };
    const c: Cam & { scene: THREE.Scene } = {
      camera, controls, render, scene,
      box: () => (model.current ? visibleBox(model.current.group) : null),
    };
    cam.current = c;
    const off = sync.add(c);
    controls.addEventListener("change", () => {
      render();
      sync.moved(c);
    });
    controls.addEventListener("start", () => (sync.touched = true));
    // the browser may take a WebGL context back (many views): say so, redraw when it is restored
    const onLost = (e: Event) => {
      e.preventDefault();
      setState("lost");
    };
    const onRestored = () => {
      setState(model.current ? "ready" : "loading");
      render();
    };
    renderer.domElement.addEventListener("webglcontextlost", onLost);
    renderer.domElement.addEventListener("webglcontextrestored", onRestored);
    const ro = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      if (width < 2 || height < 2) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      render();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      off();
      controls.dispose();
      renderer.domElement.removeEventListener("webglcontextlost", onLost); // our own release is not a loss
      renderer.domElement.removeEventListener("webglcontextrestored", onRestored);
      renderer.dispose();
      renderer.forceContextLoss();
      model.current?.dispose();
      model.current = null;
      el.removeChild(renderer.domElement);
      cam.current = null;
    };
  }, [sync]); // one shared camera for every column, made once

  // the column's name, for a screen reader (a rename doesn't rebuild the 3D view)
  useEffect(() => host.current?.querySelector("canvas")?.setAttribute("aria-label", `3D view: ${label}`), [label]);

  const visibility = () => {
    const m = model.current;
    if (!m) return;
    const h = new Set(hidden);
    m.meshes.forEach((list, guid) => list.forEach((mesh) => (mesh.visible = !h.has(partOf.get(guid) ?? ""))));
    m.edgeMat.color.set(cssVar("--fg"));
    m.edgeMat.opacity = dark() ? 0.45 : 0.3;
    cam.current?.render();
  };
  useEffect(visibility, [hidden, partOf]);
  const showLoaded = useEffectEvent((c: Cam & { scene: THREE.Scene }) => {
    visibility();
    setState("ready");
    sync.loaded(c);
    c.render();
  });

  useEffect(() => {
    const c = cam.current;
    if (!c || !url) return;
    const ctl = new AbortController();
    setState("loading");
    loadIfc(url, ctl.signal, { keepOpen: false }).then(
      (m) => {
        if (ctl.signal.aborted) return m.dispose();
        if (model.current) {
          c.scene.remove(model.current.group);
          model.current.dispose();
        }
        model.current = m;
        c.scene.add(m.group);
        showLoaded(c);
      },
      (e: Error) => e.name !== "AbortError" && setState("error"),
    );
    return () => ctl.abort();
  }, [url]);

  return (
    <div className="compare-view">
      <div className="viewer-canvas" ref={host} />
      {state !== "ready" && <p className={`viewer-note${state === "error" || state === "lost" ? " error" : ""}`}>{state === "error" ? "The model did not load" : state === "lost" ? "The view lost its graphics context: close a column" : "Loading…"}</p>}
    </div>
  );
}

type Built = { result: BuildResult } | { error: string };
const fmt = (p: Param | undefined, v: unknown) =>
  v == null ? "–" : typeof v === "number" ? `${new Intl.NumberFormat("en", { maximumFractionDigits: 2, useGrouping: false }).format(v)}${p?.unit ? `\u00a0${p.unit}` : ""}` : String(v).replace(/x/g, " × ");

/** The sub-project of each element of a build, memoized per build (it was rebuilt on every render). */
const partsCache = new WeakMap<BuildResult, Map<string, string>>();
const partsOf = (r: BuildResult | null) => {
  if (!r) return EMPTY;
  let m = partsCache.get(r);
  if (!m) partsCache.set(r, (m = new Map(r.elements.filter((e) => e.part).map((e) => [e.guid, e.part as string]))));
  return m;
};
const EMPTY = new Map<string, string>();

/** Variants side by side: a 3D view each (one camera for all), the build's summary, and the inputs that differ.
 * The columns come from the Variants section (saved variants and versions, the current inputs, the decided
 * design) or from "Compare all" next to a choice input. */
export function ComparePanel() {
  const { project } = useProject();
  const { description, complete, loadValues } = useDesign();
  const { compare, setCompare } = useCompare();
  const { setMode } = useWorkspace();
  const { hiddenParts } = useModel();
  const { buildOnce, rebuilds } = useBuild();
  const [built, setBuilt] = useState<Record<string, Built>>({});
  const sync = useMemo(() => new CameraSync(), []);
  const items = useMemo(() => compare.map((c) => ({ ...c, values: complete(c.values) })), [compare, complete]);
  const keyOf = (c: CompareItem) => JSON.stringify(Object.entries(c.values).sort());

  // build the columns one after the other (each is cached by the back end: the second time is instant); what is
  // built already and the build function are read as they are now, the effect runs again only for new columns
  const isBuilt = useEffectEvent((k: string) => !!built[k]);
  const buildIt = useEffectEvent((v: Values, signal: AbortSignal) => buildOnce(v, signal));
  useEffect(() => {
    if (!project) return;
    const ctl = new AbortController();
    (async () => {
      for (const c of items) {
        const k = keyOf(c);
        if (isBuilt(k) || ctl.signal.aborted) continue;
        try {
          const r = await buildIt(c.values, ctl.signal);
          setBuilt((b) => ({ ...b, [k]: { result: r } }));
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
          setBuilt((b) => ({ ...b, [k]: { error: buildMessage(e) } }));
        }
      }
    })();
    return () => ctl.abort();
  }, [project, items]);

  // Rebuild (after an edit to build.py) builds the columns again: the cache is keyed by values only
  useEffect(() => setBuilt({}), [rebuilds]);

  // a new set of columns starts from a fresh fit
  useEffect(() => sync.reset(), [compare, sync]);

  if (!project?.parametric) return <p className="panel-note">Compare works on parametric projects.</p>;
  const back = (
    <button className="text-button outlined" onClick={() => setMode("design")}>Back to the design</button>
  );
  if (!items.length)
    return (
      <div className="compare">
        <div className="compare-bar"><span>Nothing to compare yet</span><span className="compare-actions">{back}</span></div>
        <p className="panel-note">
          Open <strong>Variants</strong> in the Design column, tick variants or versions and press Compare, or press
          <strong> Compare all</strong> next to a choice input (for example the corner option).
        </p>
      </div>
    );

  const params = description?.params ?? [];
  const differs = params.filter((p) => new Set(items.map((c) => JSON.stringify(c.values[p.key]))).size > 1);
  const results = items.map((c) => built[keyOf(c)]);
  const labels = results.find((r) => r && "result" in r) as { result: BuildResult } | undefined;
  const summaryLabels = labels?.result.summary.map((s) => s.label) ?? [];
  // a value is marked when the built columns don't all agree on it; it's compared with the first column that
  // built (not column 1, which may have failed: then nothing would be marked)
  const reference = (label: string) => {
    const vals = results.flatMap((r) => (r && "result" in r ? [r.result.summary.find((x) => x.label === label)?.value] : []));
    return new Set(vals).size > 1 ? vals[0] : undefined;
  };
  // the views sit over the table's value columns: the same 170 px label column first, then equal columns
  const cols = { gridTemplateColumns: `170px repeat(${items.length}, minmax(220px, 1fr))` };
  const use = (c: (typeof items)[number]) => {
    const variant = c.key.match(/^variant:(.+)@(\d+)$/);
    loadValues(c.values, variant ? { id: variant[1], v: Number(variant[2]) } : null, variant ? `${c.label} v${variant[2]}` : c.label);
    setMode("design");
  };

  return (
    <div className="compare">
      <div className="compare-bar">
        <span>Comparing {items.length} · orbit one view, they all turn</span>
        <span className="compare-actions">
          {(["iso", "front", "top"] as ViewName[]).map((v) => (
            <button key={v} className="tool text" onClick={() => sync.fit(v)}>{v === "iso" ? "Fit" : v === "front" ? "Front" : "Top"}</button>
          ))}
          <button className="text-button" onClick={() => setCompare([])}>Clear</button>
          {back}
        </span>
      </div>
      <div className="compare-scroll">
        <div className="compare-cols" style={cols}>
          <div className="compare-corner" aria-hidden />
          {items.map((c, i) => {
            const b = results[i];
            const r = b && "result" in b ? b.result : null;
            return (
              <section key={c.key} className="compare-col" aria-label={c.label}>
                <header className="compare-head">
                  <h2 title={c.sub ? `${c.label} · ${c.sub}` : c.label}>{c.label}</h2>
                  <button className="icon-button small" aria-label={`Remove ${c.label}`} data-tip="Remove" onClick={() => setCompare(compare.filter((x) => x.key !== c.key))}>
                    <CloseIcon size={14} />
                  </button>
                </header>
                {b && "error" in b ? (
                  <p className="banner error compare-error" role="alert">{b.error}</p>
                ) : (
                  <MiniViewer url={r?.modelUrl ?? null} partOf={partsOf(r)} hidden={hiddenParts} sync={sync} label={c.label} />
                )}
              </section>
            );
          })}
        </div>
        <table className="data compare-table" style={{ minWidth: 170 + items.length * 221 }}>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Value</span></th>
              {items.map((c) => <th key={c.key} scope="col" title={c.sub ? `${c.label} · ${c.sub}` : c.label}>{c.label}{c.sub && <span className="th-sub">{c.sub}</span>}</th>)}
            </tr>
          </thead>
          <tbody>
            {summaryLabels.map((label) => {
              const ref = reference(label);
              return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {items.map((c, i) => {
                    const b = results[i];
                    const r = b && "result" in b ? b.result : null;
                    const s = r?.summary.find((x) => x.label === label);
                    const diff = !!s && ref !== undefined && s.value !== ref;
                    return (
                      <td key={c.key} className={`${s?.ok === false ? "fails" : ""}${diff ? " diff" : ""}`}>
                        {s?.ok !== undefined && <span className={`dot ${s.ok ? "ok" : "bad"}`} aria-hidden />}
                        {s ? summaryValue(s) : r || (b && "error" in b) ? "–" : "Building…"}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {differs.length > 0 && (
              <tr className="compare-group"><th scope="rowgroup" colSpan={items.length + 1}>Inputs that differ</th></tr>
            )}
            {differs.map((p) => (
              <tr key={p.key}>
                <th scope="row">{p.label}</th>
                {items.map((c, i) => (
                  <td key={c.key} className={i > 0 && c.values[p.key] !== items[0].values[p.key] ? "diff" : undefined}>{fmt(p, c.values[p.key])}</td>
                ))}
              </tr>
            ))}
            <tr className="compare-use">
              <th scope="row"><span className="sr-only">Use</span></th>
              {items.map((c) => (
                <td key={c.key}>
                  <button className="text-button outlined" onClick={() => use(c)} title="Put these values into the inputs and go back to the design">Use these inputs</button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        {!differs.length && <p className="panel-note">All inputs are the same.</p>}
      </div>
    </div>
  );
}

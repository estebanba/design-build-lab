import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { useWorkspace } from "../../../app/commands";
import { useHover, useModel } from "../../model/state";
import { useProject } from "../../project/state";
import type { LoadedModel } from "../../model/ifc";
import { read, write } from "../../../core/storage";
import { fitCamera, visibleBox, type ViewName } from "./fit";


const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";

/** The 3D view of the loaded model (loaded by the model state, not here). Click picks (Shift adds), drag orbits,
 * right-drag pans, wheel zooms. The selection and the pointer's element show in every view. */
export function ViewerPanel() {
  const { project } = useProject();
  const { selection, select, setHover, hiddenParts, partOf, loaded, load } = useModel();
  const { registerFit } = useWorkspace();
  const hover = useHover();
  const host = useRef<HTMLDivElement>(null);
  const three = useRef<{
    renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls;
    render: () => void; raycaster: THREE.Raycaster;
  } | null>(null);
  const model = useRef<LoadedModel | null>(null);
  const fitted = useRef<string | null>(null); // the project the camera was last fitted for
  const moved = useRef(false); // the user moved the camera: stop fitting on resize
  const fitNow = useRef<() => void>(() => {});
  const [lost, setLost] = useState(false);
  // the gestures are said until the first orbit, then never again (review B5: instructions belong where you look)
  const [hint, setHint] = useState(() => !read("workbench.hint.3d", false));
  const marks = useRef({
    hovMat: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    /** a selected mesh keeps its own colour mixed 45 % towards the accent (one material per base colour) */
    selMix: new Map<string, THREE.MeshLambertMaterial>(),
    /** and its edges in the accent: small parts are found, large ones don't flood the view (review A11) */
    selEdge: new THREE.LineBasicMaterial({ transparent: true, opacity: 1 }),
  });
  const sel = useRef<Set<string>>(new Set());
  const hov = useRef<string | null>(null);
  const handlers = useRef({ select, setHover });
  handlers.current = { select, setHover };

  // the scene, once
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(3, 6, 4);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 2000);
    camera.position.set(4, 3, 5);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    // keyboard: with the canvas focused, arrows pan (Shift + arrows orbit, three's defaults)
    renderer.domElement.tabIndex = 0;
    // the browser may take the WebGL context back (too many views, a GPU reset): say so, and redraw on restore
    const onLost = (e: Event) => {
      e.preventDefault();
      setLost(true);
    };
    const onRestored = () => {
      setLost(false);
      render();
    };
    renderer.domElement.addEventListener("webglcontextlost", onLost);
    renderer.domElement.addEventListener("webglcontextrestored", onRestored);
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "3D view of the model. Arrow keys pan, Shift and arrows orbit; Fit, Front, Side and Top are above.");
    controls.listenToKeyEvents(renderer.domElement);
    controls.keyPanSpeed = 14;
    let frame = 0;
    const render = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        renderer.render(scene, camera);
      });
    };
    controls.addEventListener("change", render);
    controls.addEventListener("start", () => {
      moved.current = true;
      setHint(false);
      write("workbench.hint.3d", true);
    });
    const ro = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      if (width < 2 || height < 2) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!moved.current) fitNow.current(); // the tile settled or was resized: keep the model in view
      render();
    });
    ro.observe(el);
    three.current = { renderer, scene, camera, controls, render, raycaster: new THREE.Raycaster() };
    if (import.meta.env.DEV) (window as unknown as { __wb: unknown }).__wb = { three, model, THREE };

    // picking: a click without dragging
    let down: { x: number; y: number } | null = null;
    const pick = (e: PointerEvent): string | null => {
      const m = model.current;
      if (!m) return null;
      const r = renderer.domElement.getBoundingClientRect();
      const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const rc = three.current!.raycaster;
      rc.setFromCamera(p, camera);
      const hit = rc.intersectObject(m.group, true).find((h) => h.object.visible && (h.object as THREE.Mesh).userData?.guid);
      return hit ? (hit.object.userData.guid as string) : null;
    };
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!down || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4;
      down = null;
      if (moved) return;
      const g = pick(e);
      if (g) handlers.current.select([g], e.shiftKey || e.metaKey || e.ctrlKey);
      else if (!e.shiftKey) handlers.current.select([]);
    };
    let moveFrame = 0;
    const onMove = (e: PointerEvent) => {
      if (e.buttons || moveFrame) return;
      moveFrame = requestAnimationFrame(() => {
        moveFrame = 0;
        handlers.current.setHover(pick(e));
      });
    };
    const onLeave = () => handlers.current.setHover(null);
    const c = renderer.domElement;
    c.addEventListener("pointerdown", onDown);
    c.addEventListener("pointerup", onUp);
    c.addEventListener("pointermove", onMove);
    c.addEventListener("pointerleave", onLeave);
    return () => {
      ro.disconnect();
      c.removeEventListener("pointerdown", onDown);
      c.removeEventListener("pointerup", onUp);
      c.removeEventListener("pointermove", onMove);
      c.removeEventListener("pointerleave", onLeave);
      controls.dispose();
      // our own release of the context is not a loss to report
      c.removeEventListener("webglcontextlost", onLost);
      c.removeEventListener("webglcontextrestored", onRestored);
      renderer.dispose();
      renderer.forceContextLoss(); // free the WebGL context now: each project switch makes a new one
      marks.current.hovMat.dispose();
      marks.current.selEdge.dispose();
      marks.current.selMix.forEach((x) => x.dispose());
      el.removeChild(c);
      three.current = null;
    };
  }, []);

  const setView = (view: ViewName) => {
    const t = three.current;
    const m = model.current;
    if (!t || !m) return;
    fitCamera(t.camera, t.controls, visibleBox(m.group), view);
    t.render();
  };

  fitNow.current = () => setView("iso");
  useEffect(() => {
    registerFit(() => setView("iso"));
    return () => {
      registerFit(null);
    };
  });

  // colours: selected in the accent, the pointer's element a lighter tint
  const paint = () => {
    const m = model.current;
    const t = three.current;
    if (!m || !t) return;
    const hi = new THREE.Color(cssVar("--hi")); // read each time: the theme may have changed
    const { hovMat, selMix, selEdge } = marks.current;
    m.edgeMat.color.set(cssVar("--fg"));
    m.edgeMat.opacity = document.documentElement.matches("[data-theme=dark]") || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches) ? 0.45 : 0.3;
    hovMat.color.copy(hi).lerp(new THREE.Color(0xffffff), 0.55);
    selEdge.color.copy(hi);
    const mixed = (base: THREE.MeshLambertMaterial) => {
      const key = `${base.uuid}/${hi.getHexString()}`;
      let x = selMix.get(key);
      if (!x) {
        x = base.clone();
        x.color = base.color.clone().lerp(hi, 0.45);
        x.opacity = Math.max(base.opacity, 0.85);
        selMix.set(key, x);
      }
      return x;
    };
    m.meshes.forEach((list, guid) => {
      const selected = sel.current.has(guid);
      for (const mesh of list) {
        mesh.material = selected ? mixed(mesh.userData.base) : hov.current === guid ? hovMat : mesh.userData.base;
        const edges = mesh.children[0] as THREE.LineSegments | undefined;
        if (edges) edges.material = selected ? selEdge : m.edgeMat;
      }
    });
    t.render();
  };

  // the theme changes: repaint edges and marks
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const mo = new MutationObserver(() => paint());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    mq.addEventListener("change", paint);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", paint);
    };
  }, []);

  // sub-projects hidden in the left panel: their meshes are not drawn and can't be picked
  const visibility = () => {
    const m = model.current;
    if (!m) return;
    const hidden = new Set(hiddenParts);
    m.meshes.forEach((list, guid) => {
      const v = !hidden.has(partOf.get(guid) ?? "");
      for (const mesh of list) mesh.visible = v;
    });
    three.current?.render();
  };
  useEffect(visibility, [hiddenParts, partOf]);

  useEffect(() => {
    sel.current = new Set(selection);
    hov.current = hover;
    paint();
  }, [selection, hover]);

  // the model: shown when the model state has it; the camera is kept between builds of the same project
  useEffect(() => {
    const t = three.current;
    if (!t || !loaded) return;
    model.current = loaded;
    t.scene.add(loaded.group);
    visibility();
    if (fitted.current !== project?.id) {
      fitted.current = project?.id ?? null;
      moved.current = false;
      setView("iso");
    }
    paint();
    return () => {
      // the model belongs to the model state: take it out of this scene and give back its own materials
      t.scene.remove(loaded.group);
      loaded.meshes.forEach((list) => list.forEach((mesh) => {
        mesh.material = mesh.userData.base;
        const edges = mesh.children[0] as THREE.LineSegments | undefined;
        if (edges) edges.material = loaded.edgeMat;
      }));
      marks.current.selMix.forEach((x) => x.dispose());
      marks.current.selMix.clear();
      if (model.current === loaded) model.current = null;
      t.render();
    };
  }, [loaded]);

  return (
    <div className="viewer">
      <div className="viewer-canvas" ref={host} />
      <div className="viewer-tools" role="toolbar" aria-label="3D view">
        <button className="tool text" onClick={() => setView("iso")} title="Fit the model, seen from the corner">Fit</button>
        <button className="tool text" onClick={() => setView("front")}>Front</button>
        <button className="tool text" onClick={() => setView("side")}>Side</button>
        <button className="tool text" onClick={() => setView("top")}>Top</button>
      </div>
      {lost && <p className="viewer-note error" role="status">The 3D view lost its graphics context (too many 3D views open?). It comes back by itself, or close a Compare column.</p>}
      {!loaded && (
        <p className={`viewer-note${load.state === "error" ? " error" : ""}`} role="status">
          {load.state === "loading" ? "Loading the model…" : load.state === "error" ? load.error : project?.parametric ? "Building…" : "This project has no model yet"}
        </p>
      )}
      {hint && <p className="viewer-hint">Drag to orbit, right-drag or arrow keys to pan, wheel to zoom. Click selects, Shift adds.</p>}
    </div>
  );
}

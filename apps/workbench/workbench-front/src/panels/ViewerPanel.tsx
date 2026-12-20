import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { useHover, useStore } from "../store";
import { loadIfc, type LoadedModel } from "../viewer/ifc";

type ViewName = "iso" | "front" | "side" | "top";

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#000";

/** The 3D view: the project's IFC through web-ifc and three.js. Click picks (Shift adds), drag orbits,
 * right-drag pans, wheel zooms. The selection and the pointer's element show in every view. */
export function ViewerPanel() {
  const { modelUrl, project, selection, select, setHover, setModelElements, setModelInfo, viewRef, hiddenParts, partOf } = useStore();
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
  const [state, setState] = useState<"empty" | "loading" | "ready" | "error">("empty");
  const [error, setError] = useState("");
  const marks = useRef({
    selMat: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    hovMat: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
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
    controls.addEventListener("start", () => (moved.current = true));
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
      renderer.dispose();
      renderer.forceContextLoss(); // free the WebGL context now: each project switch makes a new one
      marks.current.selMat.dispose();
      marks.current.hovMat.dispose();
      setModelInfo(null);
      model.current?.dispose();
      model.current = null;
      el.removeChild(c);
      three.current = null;
    };
  }, []);

  const setView = (view: ViewName) => {
    const t = three.current;
    const m = model.current;
    if (!t || !m) return;
    m.group.updateMatrixWorld(true); // the meshes' placements are not applied until the first render
    const box = new THREE.Box3(); // what is shown: hidden sub-projects don't count
    m.group.children.forEach((o) => o.visible && box.expandByObject(o));
    if (box.isEmpty()) box.setFromObject(m.group);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length() || 1;
    const dir = {
      // web-ifc turns IFC's z-up into three's y-up (x, z, -y); IFC models face -y (the lab writes the room
      // towards -y, as is usual for a front view), so the front is three's +z
      iso: new THREE.Vector3(-0.8, 0.6, 1.2), // from the left, in front: walls on the right stay behind
      front: new THREE.Vector3(0, 0, 1),
      side: new THREE.Vector3(1, 0, 0),
      top: new THREE.Vector3(0, 1, 0.0001),
    }[view].normalize();
    // the model's bounding sphere must fit the narrower of the two view angles (tall tiles are narrow)
    const vHalf = (t.camera.fov * Math.PI) / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * t.camera.aspect);
    const dist = (size / 2) / Math.sin(Math.min(vHalf, hHalf)) * 1.02;
    t.camera.position.copy(center).addScaledVector(dir, dist);
    t.camera.near = dist / 200;
    t.camera.far = dist * 50;
    t.camera.updateProjectionMatrix();
    t.controls.target.copy(center);
    t.controls.update();
    t.render();
  };

  fitNow.current = () => setView("iso");
  useEffect(() => {
    viewRef.current = { fit: () => setView("iso") };
    return () => {
      viewRef.current = null;
    };
  });

  // colours: selected in the accent, the pointer's element a lighter tint
  const paint = () => {
    const m = model.current;
    const t = three.current;
    if (!m || !t) return;
    const hi = new THREE.Color(cssVar("--hi")); // read each time: the theme may have changed
    const { selMat, hovMat } = marks.current;
    m.edgeMat.color.set(cssVar("--fg"));
    m.edgeMat.opacity = document.documentElement.matches("[data-theme=dark]") || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches) ? 0.45 : 0.3;
    selMat.color.copy(hi);
    hovMat.color.copy(hi).lerp(new THREE.Color(0xffffff), 0.55);
    m.meshes.forEach((list, guid) => {
      const mat = sel.current.has(guid) ? selMat : hov.current === guid ? hovMat : null;
      for (const mesh of list) mesh.material = mat ?? mesh.userData.base;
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

  // the model: (re)load when its URL changes; keep the camera between builds of the same project
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    // drop the shown model: nothing to show, or what replaces it failed to load
    const drop = () => {
      setModelInfo(null);
      if (!model.current) return;
      t.scene.remove(model.current.group);
      model.current.dispose();
      model.current = null;
      t.render();
    };
    if (!modelUrl) {
      drop();
      setState("empty");
      return;
    }
    const ctl = new AbortController();
    setState((s) => (s === "ready" ? s : "loading"));
    loadIfc(modelUrl, ctl.signal).then(
      (m) => {
        if (ctl.signal.aborted) {
          m.dispose();
          return;
        }
        if (model.current) {
          t.scene.remove(model.current.group);
          model.current.dispose();
        }
        model.current = m;
        t.scene.add(m.group);
        setModelInfo(m.info);
        if (!project?.parametric) setModelElements(m.elements);
        visibility();
        setState("ready");
        if (fitted.current !== project?.id) {
          fitted.current = project?.id ?? null;
          moved.current = false;
          setView("iso");
        }
        paint();
      },
      (e: Error) => {
        if (e.name === "AbortError") return;
        drop();
        setError(e.message);
        setState("error");
      },
    );
    return () => ctl.abort();
  }, [modelUrl]);

  return (
    <div className="viewer">
      <div className="viewer-canvas" ref={host} />
      <div className="viewer-tools" role="toolbar" aria-label="3D view">
        <button className="tool text" onClick={() => setView("iso")} title="Fit the model, seen from the corner">Fit</button>
        <button className="tool text" onClick={() => setView("front")}>Front</button>
        <button className="tool text" onClick={() => setView("side")}>Side</button>
        <button className="tool text" onClick={() => setView("top")}>Top</button>
      </div>
      {state !== "ready" && (
        <p className={`viewer-note${state === "error" ? " error" : ""}`} role="status">
          {state === "loading" ? "Loading the model…" : state === "error" ? error : project?.parametric ? "Building…" : "This project has no model yet"}
        </p>
      )}
      <p className="viewer-hint">Drag to orbit, right-drag or arrow keys to pan, wheel to zoom. Click selects, Shift adds.</p>
    </div>
  );
}

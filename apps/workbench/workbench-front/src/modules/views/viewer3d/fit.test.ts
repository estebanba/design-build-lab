import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { fitCamera } from "./fit";

/** The projected extent of a box, as a share of the view (1 = edge to edge). */
function extent(camera: THREE.PerspectiveCamera, box: THREE.Box3) {
  let x = 0, y = 0;
  for (const a of [box.min.x, box.max.x]) for (const b of [box.min.y, box.max.y]) for (const c of [box.min.z, box.max.z]) {
    const p = new THREE.Vector3(a, b, c).project(camera);
    x = Math.max(x, Math.abs(p.x));
    y = Math.max(y, Math.abs(p.y));
  }
  return { x, y };
}

describe("fitCamera (review A12)", () => {
  // OrbitControls.update() turns the camera to its target; this stand-in does the same
  let cam: THREE.PerspectiveCamera;
  const target = new THREE.Vector3();
  const controls = { target, update: () => cam.lookAt(target) } as never;
  const wall = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2.3, 2.6, 0.3)); // wide and flat, like the niche
  for (const [view, aspect] of [["front", 1.6], ["iso", 1], ["top", 0.6]] as const) {
    it(`fills the ${view} view (aspect ${aspect}) without cropping`, () => {
      const camera = (cam = new THREE.PerspectiveCamera(40, aspect, 0.01, 2000));
      fitCamera(camera, controls, wall, view);
      camera.updateMatrixWorld();
      const e = extent(camera, wall);
      expect(Math.max(e.x, e.y)).toBeGreaterThan(0.85); // fills the view in one direction
      expect(Math.max(e.x, e.y)).toBeLessThanOrEqual(0.93); // and stays inside it
    });
  }
});

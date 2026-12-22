import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type ViewName = "iso" | "front" | "side" | "top";

/** View directions in three's frame. web-ifc turns IFC's z-up into three's y-up (x, z, -y); IFC models face -y
 * (the lab writes the room towards -y, as is usual for a front view), so the front is three's +z. */
export const VIEW_DIR: Record<ViewName, THREE.Vector3> = {
  iso: new THREE.Vector3(-0.8, 0.6, 1.2), // from the left, in front: walls on the right stay behind
  front: new THREE.Vector3(0, 0, 1),
  side: new THREE.Vector3(1, 0, 0),
  top: new THREE.Vector3(0, 1, 0.0001),
};

/** What is shown of a model: its visible children (hidden sub-projects don't count). */
export function visibleBox(group: THREE.Object3D): THREE.Box3 {
  group.updateMatrixWorld(true); // the meshes' placements are not applied until the first render
  const box = new THREE.Box3();
  group.children.forEach((o) => o.visible && box.expandByObject(o));
  if (box.isEmpty()) box.setFromObject(group);
  return box;
}

/** Puts the camera so the box fills the view: each of the box's eight corners is projected into the camera's
 * frame and the distance is the smallest that keeps them all within 92 % of the view's half-angles (the
 * narrower one decides in a tall tile). A bounding sphere, as before, left a wide flat object small (review A12). */
export function fitCamera(camera: THREE.PerspectiveCamera, controls: OrbitControls, box: THREE.Box3, view: ViewName) {
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const dir = VIEW_DIR[view].clone().normalize(); // from the centre towards the camera
  const forward = dir.clone().negate();
  const up = Math.abs(forward.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, up).normalize();
  const camUp = new THREE.Vector3().crossVectors(right, forward).normalize();
  const vHalf = (camera.fov * Math.PI) / 360;
  const tanV = Math.tan(vHalf) * 0.92;
  const tanH = Math.tan(vHalf) * camera.aspect * 0.92;
  let dist = 0;
  const d = new THREE.Vector3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    d.set(x, y, z).sub(center);
    const depth = d.dot(forward); // further from the camera than the centre: positive
    dist = Math.max(dist, Math.abs(d.dot(right)) / tanH - depth, Math.abs(d.dot(camUp)) / tanV - depth, -depth + 0.01);
  }
  const size = box.getSize(new THREE.Vector3()).length() || 1;
  dist = Math.max(dist, size * 0.05);
  camera.position.copy(center).addScaledVector(dir, dist);
  camera.near = Math.max(dist / 200, 0.001);
  camera.far = dist + size * 50;
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.update();
}

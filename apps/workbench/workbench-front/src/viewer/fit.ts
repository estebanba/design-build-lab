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

/** Puts the camera so the box's bounding sphere fits the narrower of the two view angles (tall tiles are narrow). */
export function fitCamera(camera: THREE.PerspectiveCamera, controls: OrbitControls, box: THREE.Box3, view: ViewName) {
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length() || 1;
  const dir = VIEW_DIR[view].clone().normalize();
  const vHalf = (camera.fov * Math.PI) / 360;
  const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
  const dist = (size / 2) / Math.sin(Math.min(vHalf, hHalf)) * 1.02;
  camera.position.copy(center).addScaledVector(dir, dist);
  camera.near = dist / 200;
  camera.far = dist * 50;
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.update();
}

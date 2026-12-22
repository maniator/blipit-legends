import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";
import type { PerspectiveCamera } from "three";
import { Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { keepCameraInPark, keepTargetInPark } from "./parkBounds";

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

/** The view through a camera whose subject is `metres` away. */
export const poseOf = (camera: PerspectiveCamera, metres: number): CameraPose => {
  const target = camera
    .getWorldDirection(new Vector3())
    .multiplyScalar(metres)
    .add(camera.position);
  return { position: camera.position.toArray(), target: target.toArray(), fov: camera.fov };
};

/** Behind home plate, looking out over the infield. */
const HOME_VIEW: CameraPose = { position: [-6, 6.5, 14.5], target: [0, 1, -16], fov: 45 };
const FARTHEST = 90;
/** A longer lens than this, from far off, swings wildly at the slightest touch. */
const HAND_HELD_LENS = 24;
const WIDEST_LENS = 75;

const slope = (fov: number): number => Math.tan((fov * Math.PI) / 360);
const lensFor = (halfHeight: number): number =>
  Math.min(WIDEST_LENS, (Math.atan(halfHeight) * 360) / Math.PI);
const DOUBLE_TAP = { ms: 320, px: 28 };

/** The camera a viewer flies by hand, by mouse, touch or keyboard, kept inside the ballpark. */
export class FreeCamera {
  private readonly controls: OrbitControls;
  private readonly tabIndex: number;
  private press: { t: number; x: number; y: number } | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;
  /**
   * Broadcast cameras stand in the seats, where this one may not go. Such a view is kept as it
   * is until the viewer takes hold of the camera.
   */
  private untouched = false;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly start: CameraPose = HOME_VIEW,
  ) {
    this.controls = new OrbitControls(camera, canvas);
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.minDistance = 3;
    this.controls.keyPanSpeed = 24;
    this.tabIndex = canvas.tabIndex;
    canvas.tabIndex = 0;
    // Listening before the controls do, so that they already work from the allowed place.
    for (const type of ["pointerdown", "wheel", "keydown"] as const)
      canvas.addEventListener(type, this.takeHold, { capture: true, passive: true });
    this.controls.listenToKeyEvents(canvas);
    canvas.addEventListener("pointerdown", this.handleDown);
    canvas.addEventListener("pointerup", this.handleUp);
    canvas.addEventListener("keydown", this.handleKey);
    this.reset();
  }

  reset(): void {
    this.place(this.start);
    this.untouched = this.start !== HOME_VIEW;
  }

  pose(): CameraPose {
    const { position, fov } = this.camera;
    return { position: position.toArray(), target: this.controls.target.toArray(), fov };
  }

  place({ position, target, fov }: CameraPose): void {
    this.untouched = false;
    this.camera.position.set(...position);
    this.controls.target.set(...target);
    this.controls.maxDistance = Math.max(
      FARTHEST,
      this.camera.position.distanceTo(this.controls.target),
    );
    this.setLens(fov);
    this.camera.lookAt(this.controls.target);
  }

  setLens(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Walks up to the subject along the line of sight until an ordinary lens will do, and onto
   * the field if need be. The lens changes along, so the subject keeps its size.
   */
  private takeHold = (event: Event): void => {
    if (!this.untouched) return;
    if (event instanceof KeyboardEvent && !event.key.startsWith("Arrow")) return;
    this.untouched = false;
    const { camera } = this;
    const { target } = this.controls;
    const size = slope(camera.fov) * camera.position.distanceTo(target);
    const near = size / slope(HAND_HELD_LENS);
    if (camera.fov < HAND_HELD_LENS)
      camera.position.sub(target).setLength(Math.max(near, this.controls.minDistance)).add(target);
    camera.position.set(...keepCameraInPark(camera.position.toArray()));
    target.set(...keepTargetInPark(target.toArray()));
    const after = camera.position.distanceTo(target);
    this.setLens(lensFor(size / after));
    this.controls.maxDistance = Math.max(FARTHEST, after);
  };

  update(people: readonly GroundPoint[]): void {
    if (this.untouched) return;
    const { target } = this.controls;
    this.controls.update();
    target.set(...keepTargetInPark([target.x, target.y, target.z]));
    const { x, y, z } = this.camera.position;
    this.camera.position.set(...keepCameraInPark([x, y, z], people));
    this.camera.lookAt(target);
  }

  private handleDown = ({ isPrimary, timeStamp, clientX, clientY }: PointerEvent): void => {
    // A second finger makes it a pinch, not a tap.
    this.press = isPrimary ? { t: timeStamp, x: clientX, y: clientY } : null;
  };

  private handleUp = ({ timeStamp, clientX, clientY }: PointerEvent): void => {
    const { press, lastTap } = this;
    const near = (p: { x: number; y: number }) =>
      Math.hypot(clientX - p.x, clientY - p.y) < DOUBLE_TAP.px;
    this.press = null;
    this.lastTap = null;
    if (!press || timeStamp - press.t > DOUBLE_TAP.ms || !near(press)) return;
    if (lastTap && timeStamp - lastTap.t < DOUBLE_TAP.ms * 1.5 && near(lastTap)) this.reset();
    else this.lastTap = { t: timeStamp, x: clientX, y: clientY };
  };

  private handleKey = (event: KeyboardEvent): void => {
    if (event.key !== "Home" && event.key.toLowerCase() !== "r") return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    this.reset();
  };

  dispose(): void {
    this.controls.dispose();
    this.canvas.tabIndex = this.tabIndex;
    for (const type of ["pointerdown", "wheel", "keydown"] as const)
      this.canvas.removeEventListener(type, this.takeHold, { capture: true });
    this.canvas.removeEventListener("pointerdown", this.handleDown);
    this.canvas.removeEventListener("pointerup", this.handleUp);
    this.canvas.removeEventListener("keydown", this.handleKey);
  }
}

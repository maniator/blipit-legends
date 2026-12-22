import type { GroundPoint } from "@feat/broadcast/field/geometry";
import type { PerspectiveCamera } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { keepCameraInPark, keepTargetInPark } from "./parkBounds";

/** Behind home plate, looking out over the infield. */
const HOME_VIEW = { position: [-6, 6.5, 14.5], target: [0, 1, -16], fov: 45 } as const;
const DOUBLE_TAP = { ms: 320, px: 28 };

/** The camera a viewer flies by hand, by mouse, touch or keyboard, kept inside the ballpark. */
export class FreeCamera {
  private readonly controls: OrbitControls;
  private readonly tabIndex: number;
  private press: { t: number; x: number; y: number } | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
  ) {
    this.controls = new OrbitControls(camera, canvas);
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 90;
    this.controls.keyPanSpeed = 24;
    this.tabIndex = canvas.tabIndex;
    canvas.tabIndex = 0;
    this.controls.listenToKeyEvents(canvas);
    canvas.addEventListener("pointerdown", this.handleDown);
    canvas.addEventListener("pointerup", this.handleUp);
    canvas.addEventListener("keydown", this.handleKey);
    this.reset();
  }

  reset(): void {
    this.camera.position.set(...HOME_VIEW.position);
    this.controls.target.set(...HOME_VIEW.target);
    this.camera.fov = HOME_VIEW.fov;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  update(people: readonly GroundPoint[]): void {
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
    // Not a letter: those belong to the whole broadcast, R to replays.
    if (event.key !== "Home") return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    this.reset();
  };

  dispose(): void {
    this.controls.dispose();
    this.canvas.tabIndex = this.tabIndex;
    this.canvas.removeEventListener("pointerdown", this.handleDown);
    this.canvas.removeEventListener("pointerup", this.handleUp);
    this.canvas.removeEventListener("keydown", this.handleKey);
  }
}

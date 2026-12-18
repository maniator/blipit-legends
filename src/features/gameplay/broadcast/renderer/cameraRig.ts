import type { BroadcastFrame, BroadcastPlay } from "@feat/gameplay/broadcast/model";
import { PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import type { CameraMode } from "./cameraDirector";
import { chooseShot, shotPose } from "./cameraDirector";

interface DirectorFrame {
  frame: BroadcastFrame;
  kind?: BroadcastPlay["kind"];
  delta: number;
  reducedMotion: boolean;
}

export class CameraRig {
  readonly camera = new PerspectiveCamera(45, 1, 0.1, 800);
  private controls: OrbitControls;
  private shot?: ReturnType<typeof chooseShot>;
  private target = new Vector3();
  private targetBuffer = new Vector3();
  private mode: CameraMode;
  private timeSinceCut = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    mode: CameraMode,
    private wake?: () => void,
  ) {
    this.mode = mode;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 155;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.enablePan = false;
    this.controls.addEventListener("change", this.changed);
    canvas.addEventListener("keydown", this.keydown);
    this.setMode(mode);
  }

  setMode(mode: CameraMode) {
    this.mode = mode;
    this.shot = undefined;
    const free = mode === "free";
    this.controls.enabled = free;
    this.canvas.tabIndex = free ? 0 : -1;
    this.canvas.style.touchAction = free ? "none" : "pan-y";
    this.canvas.setAttribute(
      "aria-label",
      free ? "Free camera: arrow keys orbit, plus and minus zoom" : "3D baseball field",
    );
  }

  private changed = () => {
    if (this.mode === "free") this.wake?.();
  };

  private keydown = (event: KeyboardEvent) => {
    if (this.mode !== "free" || event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case "ArrowLeft":
        this.controls.rotateLeft(0.09);
        break;
      case "ArrowRight":
        this.controls.rotateLeft(-0.09);
        break;
      case "ArrowUp":
        this.controls.rotateUp(0.09);
        break;
      case "ArrowDown":
        this.controls.rotateUp(-0.09);
        break;
      case "+":
      case "=":
        this.controls.dollyIn(0.9);
        break;
      case "-":
        this.controls.dollyOut(0.9);
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.controls.update();
  };

  resize(width: number, height: number) {
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  update({ frame, kind, delta, reducedMotion }: DirectorFrame) {
    this.controls.enableDamping = !reducedMotion;
    this.timeSinceCut += delta;
    let next = chooseShot(this.mode, { phase: frame.phase, kind, reducedMotion });
    // Let a shot breathe briefly. In manual mode a selection takes effect immediately.
    if (
      this.mode === "automatic" &&
      !reducedMotion &&
      next !== "pitching" &&
      this.shot &&
      this.timeSinceCut < 330
    ) {
      next = this.shot;
    }
    if (next === "free" && this.shot === "free") {
      this.controls.update(delta / 1000);
      return;
    }
    const pose = shotPose(next, frame.ball);
    const cut = this.shot !== next;
    this.targetBuffer.fromArray(pose.target);
    if (cut || reducedMotion) {
      this.camera.position.fromArray(pose.position);
      this.target.copy(this.targetBuffer);
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
      this.timeSinceCut = 0;
    } else {
      this.target.lerp(this.targetBuffer, 1 - Math.exp(-delta / 55));
    }
    this.camera.lookAt(this.target);
    this.shot = next;
    if (next === "free") {
      this.controls.target.copy(this.target);
      this.controls.update();
    }
  }

  dispose() {
    this.canvas.removeEventListener("keydown", this.keydown);
    this.controls.removeEventListener("change", this.changed);
    this.controls.dispose();
  }
}

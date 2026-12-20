import type { BroadcastFrame, BroadcastPlay } from "@feat/gameplay/broadcast/model";
import { PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { fieldAngle } from "./actionShots";
import type { CameraMode } from "./cameraDirector";
import { chooseShot, framingScale, shotPose } from "./cameraDirector";

const PITCH_HOLD_MS = 75;

interface DirectorFrame {
  frame: BroadcastFrame;
  kind?: BroadcastPlay["kind"];
  contact?: BroadcastPlay["contact"];
  thirdOut?: boolean;
  delta: number;
  reducedMotion: boolean;
  seeking?: boolean;
  replaying?: boolean;
}

export class CameraRig {
  readonly camera = new PerspectiveCamera(45, 1, 0.1, 800);
  private controls: OrbitControls;
  private shot?: ReturnType<typeof chooseShot>;
  private target = new Vector3();
  private targetBuffer = new Vector3();
  private mode: CameraMode;
  private timeSinceCut = 0;
  private transitionPhase?: string;
  private savedOrbitFov?: number;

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
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.cursor.set(0, 0, 40);
    this.controls.maxTargetRadius = 92;
    this.controls.addEventListener("change", this.changed);
    canvas.addEventListener("keydown", this.keydown);
    this.setMode(mode);
  }

  setMode(mode: CameraMode) {
    this.savedOrbitFov = undefined;
    this.mode = mode;
    this.shot = undefined;
    const free = mode === "free";
    this.controls.enabled = free;
    this.canvas.tabIndex = free ? 0 : -1;
    this.canvas.style.touchAction = free ? "none" : "pan-y pinch-zoom";
    this.canvas.setAttribute(
      "aria-label",
      free
        ? "Free camera: arrow keys orbit, Shift and arrows pan, plus and minus zoom"
        : "3D baseball field",
    );
  }

  private changed = () => {
    if (this.mode === "free") this.wake?.();
  };

  private keydown = (event: KeyboardEvent) => {
    if (!this.controls.enabled || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.shiftKey && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
      const offset = this.camera.getWorldDirection(new Vector3());
      offset.y = 0;
      offset.normalize();
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") offset.cross(this.camera.up);
      offset.multiplyScalar(
        this.controls.getDistance() *
          0.045 *
          (event.key === "ArrowDown" || event.key === "ArrowLeft" ? -1 : 1),
      );
      this.camera.position.add(offset);
      this.controls.target.add(offset);
    } else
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

  update({
    frame,
    kind,
    contact,
    thirdOut,
    delta,
    reducedMotion,
    seeking,
    replaying,
  }: DirectorFrame) {
    this.controls.enableDamping = !reducedMotion;
    this.timeSinceCut += delta;
    let next = chooseShot(this.mode, {
      aspect: this.camera.aspect,
      phase: frame.phase,
      kind,
      contact,
      thirdOut,
      reducedMotion,
      frame,
    });
    // Live coverage follows the runners after the pickup. The alternate
    // replay can stay on the outfielder and the return to the cutoff.
    if (
      replaying &&
      !reducedMotion &&
      this.mode === "automatic" &&
      next === "runner" &&
      (kind === "double" || kind === "triple") &&
      frame.players.some((p) => p.defense?.role === "cutoff")
    )
      next = "outfield";
    // A paused seek may render just once. Use the exact shot and target
    // in that frame, without holding or easing from the previous position.
    const snap = reducedMotion || seeking;
    if (
      this.mode === "automatic" &&
      !snap &&
      next !== "pitching" &&
      next !== "presentation" &&
      this.shot !== "presentation" &&
      this.shot &&
      this.timeSinceCut < (this.shot === "pitching" ? PITCH_HOLD_MS : 330)
    ) {
      next = this.shot;
    }
    if (this.mode === "free" && next === "presentation" && this.controls.enabled) {
      if (this.shot === "free") {
        this.controls.saveState();
        this.savedOrbitFov = this.camera.fov;
      }
      this.controls.enabled = false;
    }
    if (next === "free" && !this.controls.enabled) {
      this.controls.enabled = true;
      if (this.savedOrbitFov !== undefined) {
        this.camera.fov = this.savedOrbitFov;
        this.savedOrbitFov = undefined;
        this.controls.reset();
        this.shot = "free";
        this.transitionPhase = undefined;
        this.timeSinceCut = 0;
        return;
      }
    }
    if (next === "free" && this.shot === "free") {
      this.controls.update(delta / 1000);
      return;
    }
    const reverse =
      replaying &&
      !reducedMotion &&
      this.mode === "automatic" &&
      (next === "outfield" || next === "infield") &&
      frame.players.some((player) => player.defense?.role === "pursuit");
    // With reduced motion keep the crowd shot fixed instead of panning.
    const cue =
      reducedMotion && next === "presentation" && frame.transition
        ? { ...frame.transition, progress: 0.5 }
        : frame.transition;
    const pose = reverse
      ? fieldAngle(frame.ball, frame.players, { outfield: next === "outfield", replay: true })
      : shotPose(next, frame.ball, frame.players, kind, cue);
    const phase =
      next === "presentation" && frame.transition
        ? frame.transition.kind + "/" + frame.transition.phase
        : undefined;
    const cut =
      this.shot !== next ||
      this.transitionPhase !== phase ||
      this.camera.position.x !== pose.position[0];
    this.transitionPhase = phase;
    const portrait = framingScale(this.camera.aspect);
    const fov = Math.min(76, pose.fov * portrait);
    this.targetBuffer.fromArray(pose.target);
    if (cut || snap) {
      this.camera.position.fromArray(pose.position);
      this.target.copy(this.targetBuffer);
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      // A seek can land one frame before the ball leaves the pitching lens.
      // Let the director cut on resume without restarting the pitch hold.
      this.timeSinceCut = seeking && next === "pitching" ? PITCH_HOLD_MS : 0;
    } else {
      // Dampen movement without letting a fast throw outrun the frame.
      const radius = this.camera.position.distanceTo(this.targetBuffer);
      const slack =
        0.42 * radius * Math.tan((Math.PI * fov) / 360) * Math.min(1, this.camera.aspect);
      const lag = this.target.distanceTo(this.targetBuffer);
      this.target.lerp(
        this.targetBuffer,
        1 - Math.min(Math.exp(-delta / 55), lag ? slack / lag : 1),
      );
      if (Math.abs(this.camera.fov - fov) > 0.01) {
        this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-delta / 140));
        this.camera.updateProjectionMatrix();
      }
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

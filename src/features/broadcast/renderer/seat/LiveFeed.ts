import type { PlayScript } from "@feat/broadcast/timeline/types";
import type { Camera, Scene, WebGLRenderer } from "three";
import {
  Frustum,
  HalfFloatType,
  Matrix4,
  PerspectiveCamera,
  Sphere,
  Vector3,
  WebGLRenderTarget,
} from "three";

import { CameraRig } from "../cameras/CameraRig";
import type { Ballpark, QualityLevel } from "../types";
import { SCREEN } from "./seats";

/** The television picture that people in the stands see on the big screen. */
const WIDTH = 512;
const HEIGHT = 288;
/** Pictures a second. Each is one more drawing of the ballpark, so phones get fewer. */
const RATE: Record<QualityLevel, number> = { low: 0, medium: 6, high: 12, ultra: 15 };
/** The rate on a device that is falling behind: the viewer's own picture comes first. */
const STRAINED = 3;
/** Seconds a frame lasts, on average, on such a device. */
const SLOW = 1 / 27;
/** How much longer than usual a frame may last after a picture before that counts as a stumble. */
const STUMBLE = 1.5;
/** A frame shorter than this is no stumble, whatever a fast display usually manages. */
const FINE = 1 / 40;
/** Frames in which a stumble shows: the graphics card can be one behind. */
const AFTERMATH = 2;
/** Metres round the middle of the screen that must be in view for it to be worth filling. */
const REACH = 12;

interface Options {
  renderer: WebGLRenderer;
  scene: Scene;
  park: Ballpark;
  quality: QualityLevel;
}

interface Moment {
  frame: { script: PlayScript; time: number };
  viewer: Camera;
  clock: number;
  dt: number;
  pose: (camera: PerspectiveCamera) => void;
}

export class LiveFeed {
  private readonly camera = new PerspectiveCamera(30, WIDTH / HEIGHT, 0.3, 900);
  private readonly rig = new CameraRig(this.camera);
  /** A TV camera can see the screen itself, so it films the last picture while making the next. */
  private targets: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  private waited = Infinity;
  /** Seconds an ordinary frame lasts, and how many times that one lasts after a picture. */
  private pace = 1 / 60;
  private stumble = 1;
  private worst = 0;
  private sinceDrawn = Infinity;
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly spot = new Sphere(new Vector3(...SCREEN.centre), REACH);

  constructor(private readonly options: Options) {}

  private seenBy(viewer: Camera): boolean {
    this.matrix.multiplyMatrices(viewer.projectionMatrix, viewer.matrixWorldInverse);
    return this.frustum.setFromProjectionMatrix(this.matrix).intersectsSphere(this.spot);
  }

  /**
   * Call before the players are posed for the viewer: `pose` shows only those a camera can see.
   * `clock` is the ballpark's own time. Returns true after drawing a picture, so that the viewer's
   * can go without something for one frame.
   */
  update({ frame, viewer, clock, dt, pose }: Moment): boolean {
    const { renderer, scene, park, quality } = this.options;
    const rate = RATE[quality];
    if (!rate) return false;
    this.waited += dt;
    this.time(Math.min(dt, 0.1));
    const strained = this.pace > SLOW || this.stumble > STUMBLE;
    const wait = 1 / (strained ? Math.min(rate, STRAINED) : rate);
    if (!park.wantsLivePicture()) {
      // The screen has moved on to something else: an old picture must not flash up after it.
      park.setLivePicture(null);
      return false;
    }
    if (this.waited < wait || !this.seenBy(viewer)) return false;
    this.rig.update({ ...frame, replaying: false }, "auto", Math.min(this.waited, 0.25));
    this.waited = 0;
    this.targets ??= [this.target(), this.target()];
    const [next, last] = this.targets;
    this.targets = [last, next];
    this.camera.updateMatrixWorld();
    pose(this.camera);
    const restore = park.film(clock, this.camera);
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(next);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
    restore();
    park.setLivePicture(next.texture);
    this.sinceDrawn = 0;
    this.worst = 0;
    return true;
  }

  /** Learns what a picture costs this device. Nothing moves while paused, so that says nothing. */
  private time(dt: number): void {
    if (!dt) return;
    if (++this.sinceDrawn > AFTERMATH) {
      this.pace += (dt - this.pace) * 0.05;
      return;
    }
    this.worst = Math.max(this.worst, dt);
    if (this.sinceDrawn < AFTERMATH) return;
    const times = this.worst < FINE ? 1 : Math.min(this.worst / this.pace, 3);
    this.stumble += (times - this.stumble) * 0.3;
  }

  private target(): WebGLRenderTarget {
    return new WebGLRenderTarget(WIDTH, HEIGHT, { type: HalfFloatType, samples: 2 });
  }

  /** Back to what the ballpark puts on its screen by itself. */
  dispose(): void {
    if (!this.targets) return;
    this.options.park.setLivePicture(null);
    this.targets.forEach((target) => target.dispose());
    this.targets = null;
  }
}

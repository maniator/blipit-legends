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
/** Pictures a second. Each is the whole ballpark drawn once more, so phones get fewer. */
const RATE: Record<QualityLevel, number> = { low: 0, medium: 6, high: 12, ultra: 15 };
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
   * `clock` is the ballpark's own time.
   */
  update({ frame, viewer, clock, dt, pose }: Moment): void {
    const { renderer, scene, park, quality } = this.options;
    const rate = RATE[quality];
    if (!rate || !park.setLivePicture) return;
    this.waited += dt;
    if (this.waited < 1 / rate || !this.seenBy(viewer)) return;
    this.rig.update({ ...frame, replaying: false }, "auto", Math.min(this.waited, 0.25));
    this.waited = 0;
    this.targets ??= [this.target(), this.target()];
    const [next, last] = this.targets;
    this.targets = [last, next];
    this.camera.updateMatrixWorld();
    pose(this.camera);
    // The stands draw only the people a camera sees; the viewer's own come back right after this.
    park.update(clock, 0, this.camera);
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(next);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
    park.setLivePicture(next.texture);
  }

  private target(): WebGLRenderTarget {
    return new WebGLRenderTarget(WIDTH, HEIGHT, { type: HalfFloatType, samples: 2 });
  }

  /** Back to what the ballpark puts on its screen by itself. */
  dispose(): void {
    if (!this.targets) return;
    this.options.park.setLivePicture?.(null);
    this.targets.forEach((target) => target.dispose());
    this.targets = null;
  }
}

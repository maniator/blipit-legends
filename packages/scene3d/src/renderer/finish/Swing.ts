import type { PerspectiveCamera } from "three";
import { Matrix4, Vector3 } from "three";

/** Seconds the shutter stays open: a third of one television field, usual for sport. */
const SHUTTER = 1 / 180;
/** Between two pictures of one camera; anything beyond is a cut to another one. */
const CUT = { metres: 1.5, cosine: Math.cos((7 * Math.PI) / 180), zoom: 1.25 };
/** The clock never counts more than a tenth of a second at once, so past that the time is unknown. */
const HICCUP = 0.099;

/**
 * How the park moves across the picture while a camera swings, so that it streaks as it does on
 * television. Nothing streaks across a cut or while the picture stands still.
 */
export class Swing {
  /** Share of the way since the previous picture that the shutter was open for; 0 is no streak. */
  readonly amount = { value: 0 };
  /** From this picture's view space to the previous picture's screen. */
  readonly before = { value: new Matrix4() };
  private readonly world = new Matrix4();
  private readonly view = new Matrix4();
  private readonly lens = new Matrix4();
  private readonly now = new Vector3();
  private readonly then = new Vector3();

  /** Takes the next picture's camera; `dt` is the time since the previous one. */
  follow(camera: PerspectiveCamera, dt: number): void {
    const { now, then, world, view, lens } = this;
    const { matrixWorld, matrixWorldInverse, projectionMatrix } = camera;
    const zoom = projectionMatrix.elements[5] / (lens.elements[5] || 1);
    const moved = now
      .setFromMatrixPosition(matrixWorld)
      .distanceTo(then.setFromMatrixPosition(world));
    const turned = now.setFromMatrixColumn(matrixWorld, 2).dot(then.setFromMatrixColumn(world, 2));
    const shape = (m: Matrix4) => m.elements[0] / (m.elements[5] || 1);
    const reshaped = Math.abs(shape(projectionMatrix) - shape(lens)) > 1e-4;
    const jumped =
      moved > CUT.metres || turned < CUT.cosine || zoom > CUT.zoom || zoom < 1 / CUT.zoom;
    const cut = jumped || reshaped || dt >= HICCUP;
    // A camera at rest leaves no streaks, so spare the work.
    const still = moved < 1e-4 && turned > 1 - 1e-9 && Math.abs(zoom - 1) < 1e-5;
    this.amount.value = cut || still || dt <= 0 ? 0 : Math.min(1, SHUTTER / dt);
    this.before.value.multiplyMatrices(lens, view).multiply(matrixWorld);
    world.copy(matrixWorld);
    view.copy(matrixWorldInverse);
    lens.copy(projectionMatrix);
  }
}

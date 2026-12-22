import type { Level, PartGeometry } from "./assets";

/** Middle of the skull in the bind pose. Every hat surrounds it. */
export const SKULL = [0, 1.765, 0.045] as const;
export const HATS: ReadonlySet<string> = new Set(["cap", "helmet", "catcher_helmet"]);
const UNDER_HATS: ReadonlySet<string> = new Set(["head"]);
export const goesUnder = (part: string): boolean => UNDER_HATS.has(part);

/** Nothing under a hat reaches below this, so the face and neck are never tested. */
const LOWEST = 1.64;
/** A batting helmet has room for the ears, so around them only the scalp above is pressed in. */
export const ABOVE_EARS = 1.735;
const FADE = 0.012;
/** Clearance under a hat, in metres. Coarser models cut more corners, so they need more. */
export const HAT_GAP: Record<Level, number> = { near: 0.003, mid: 0.0045, far: 0.011 };
/**
 * Also looks above each vertex, so hair below the brim slopes in under it. The further below, the
 * further it may stand out again.
 */
const LOOK_UP = [0, 0.01, 0.022];
const BACK_LOOK_UP = [...LOOK_UP, 0.036, 0.052, 0.068];
const LOOSEN = 0.12;
const EAR_LOOSEN = 1.2;
const TEMPLE = 0.05;
/** Where ears stick out. A cap rests on them; it doesn't fold them away. */
const byEar = (x: number, z: number): boolean => Math.abs(x) > 0.07 && z > -0.005 && z < 0.06;
const AROUND = 32;
const UP = 20;

const clampIndex = (value: number, size: number) => Math.min(size - 1, Math.max(0, value));
const column = (x: number, z: number) =>
  clampIndex(Math.floor(((Math.atan2(x, z) / Math.PI + 1) / 2) * AROUND), AROUND);
const row = (y: number, r: number) =>
  clampIndex(Math.floor((Math.asin(y / r) / Math.PI + 0.5) * UP), UP);

/** Distance from the skull's middle to the lining of a hat, by direction. */
export class HatLining {
  private readonly cells: number[][] = Array.from({ length: AROUND * UP }, () => []);
  private readonly corners: Float32Array;

  constructor(position: Float32Array, index: PartGeometry["index"]) {
    this.corners = new Float32Array(index.length * 3);
    for (let i = 0; i < index.length; i++) {
      for (let k = 0; k < 3; k++) this.corners[i * 3 + k] = position[index[i] * 3 + k] - SKULL[k];
    }
    for (let t = 0; t < index.length / 3; t++) this.file(t);
  }

  /** Lists a triangle under every direction cell it may cover. */
  private file(triangle: number): void {
    const c = this.corners.subarray(triangle * 9, triangle * 9 + 9);
    const columns: number[] = [];
    const rows: number[] = [];
    for (let i = 0; i < 9; i += 3) {
      columns.push(column(c[i], c[i + 2]));
      rows.push(row(c[i + 1], Math.hypot(c[i], c[i + 1], c[i + 2])));
    }
    const low = Math.min(...rows);
    const high = Math.max(...rows);
    const left = Math.min(...columns);
    const right = Math.max(...columns);
    // Close to the crown a triangle can span any angle, and behind the head angles wrap around.
    const whole = high >= UP - 4 || right - left > AROUND / 2;
    for (let r = Math.max(0, low - 1); r <= Math.min(UP - 1, high + 1); r++) {
      const from = whole ? 0 : left - 1;
      const to = whole ? AROUND - 1 : right + 1;
      for (let k = from; k <= to; k++) {
        this.cells[r * AROUND + ((k + AROUND) % AROUND)].push(triangle);
      }
    }
  }

  /** Metres to the nearest hat surface along a direction, or Infinity when it is open there. */
  reach(x: number, y: number, z: number): number {
    const r = Math.hypot(x, y, z);
    if (r === 0) return Infinity;
    const [dx, dy, dz] = [x / r, y / r, z / r];
    let nearest = Infinity;
    for (const t of this.cells[row(dy, 1) * AROUND + column(dx, dz)]) {
      const hit = this.cast(t * 9, dx, dy, dz);
      if (hit > 0 && hit < nearest) nearest = hit;
    }
    return nearest;
  }

  /** Möller–Trumbore from the origin; −1 for a miss. */
  private cast(o: number, dx: number, dy: number, dz: number): number {
    const c = this.corners;
    const e1x = c[o + 3] - c[o];
    const e1y = c[o + 4] - c[o + 1];
    const e1z = c[o + 5] - c[o + 2];
    const e2x = c[o + 6] - c[o];
    const e2y = c[o + 7] - c[o + 1];
    const e2z = c[o + 8] - c[o + 2];
    const px = dy * e2z - dz * e2y;
    const py = dz * e2x - dx * e2z;
    const pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) return -1;
    const u = -(c[o] * px + c[o + 1] * py + c[o + 2] * pz) / det;
    if (u < -1e-4 || u > 1.0001) return -1;
    const qx = -(c[o + 1] * e1z - c[o + 2] * e1y);
    const qy = -(c[o + 2] * e1x - c[o] * e1z);
    const qz = -(c[o] * e1y - c[o + 1] * e1x);
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < -1e-4 || u + v > 1.0001) return -1;
    return (e2x * qx + e2y * qy + e2z * qz) / det;
  }
}

/** Presses the scalp inside the hat, whatever the head's shape or level of detail. */
export const tuckUnder = (
  position: Float32Array,
  hat: HatLining,
  gap: number,
  lowestByEar = LOWEST,
): Float32Array => {
  const out = position.slice();
  for (let i = 0; i < out.length; i += 3) {
    const ear = byEar(out[i], out[i + 2]);
    const lowest = ear ? lowestByEar : LOWEST;
    const share = Math.min(1, (out[i + 1] - lowest) / FADE + (lowest === LOWEST ? 1 : 0));
    if (out[i + 1] < lowest || share <= 0) continue;
    const x = out[i] - SKULL[0];
    const y = out[i + 1] - SKULL[1];
    const z = out[i + 2] - SKULL[2];
    const r = Math.hypot(x, y, z);
    let limit = Infinity;
    const lifts = out[i + 2] < TEMPLE ? BACK_LOOK_UP : LOOK_UP;
    const loosen = ear ? EAR_LOOSEN : LOOSEN;
    for (const lift of lifts) {
      limit = Math.min(limit, hat.reach(x, y + lift, z) + Math.max(0, lift - 0.01) * loosen);
    }
    if (r <= limit - gap) continue;
    const k = 1 + ((limit - gap) / r - 1) * share;
    out[i] = SKULL[0] + x * k;
    out[i + 1] = SKULL[1] + y * k;
    out[i + 2] = SKULL[2] + z * k;
  }
  return out;
};

/** The skin of a head goes down behind the jersey's buttons: from here on it leans back … */
const CHEST = 1.49;
const CHEST_FADE = 0.05;
/** … this far, so that no shirt shows it. Shirts of slim people lie closer still. */
const CHEST_BACK = 0.018;
const SLIM_BACK = 0.012;

/** Keeps the skin below the collar behind the shirt. */
export const tuckChest = (position: Float32Array, lean = 0): Float32Array => {
  const out = position.slice();
  for (let i = 0; i < out.length; i += 3) {
    const share = Math.min(1, (CHEST - out[i + 1]) / CHEST_FADE);
    if (share <= 0 || out[i + 2] < 0.05) continue;
    out[i + 2] -= share * CHEST_BACK + Math.min(1, share * 2) * SLIM_BACK * Math.max(0, lean);
  }
  return out;
};

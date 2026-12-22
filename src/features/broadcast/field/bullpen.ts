import { BULLPEN, fenceAt, offsetPoint, wallAt } from "@feat/broadcast/renderer/ballpark/layout";

import type { GroundPoint } from "./geometry";
import { MOUND_HEIGHT, RUBBER_DISTANCE } from "./geometry";

/**
 * The two bullpens behind the outfield wall. Places in them are metres `along` the wall from the
 * middle of the pen, toward the foul pole, and metres `out` from it, away from the field. The two
 * pens are mirror images, the home side's in right field.
 */
export interface PenSpot {
  along: number;
  out: number;
}

const RUBBER_ALONG = 9.2;
const FT = 0.3048;

export const PEN = {
  /** Metres from the wall of the two lanes that people throw in. */
  lanes: [2.7, 5.1],
  rubber: RUBBER_ALONG,
  plate: RUBBER_ALONG - RUBBER_DISTANCE,
  /** The middle of the seat, and where the bench begins and ends. */
  bench: { out: 7.5, from: -3.8, to: 4.6 },
  /** The rail by the wall that people lean on to watch the game. */
  rail: { out: 0.85, from: -5.4, to: 4.4 },
  /** The door in the wall at the back, to the clubhouse. */
  door: -7.4,
} as const;

/** Width of the gate, and how far it is from the end of the pen, metres. */
const GATE_WIDTH = 1.4;
const GATE_FROM_END = 0.35;

const sideOf = (team: 0 | 1): 1 | -1 => (team === 1 ? 1 : -1);

/** Running positions along the wall at which a pen begins and ends, in the order of the wall. */
export const penEnds = (team: 0 | 1): readonly [number, number] =>
  team === 1
    ? [fenceAt(BULLPEN.from), fenceAt(BULLPEN.to)]
    : [fenceAt(-BULLPEN.to), fenceAt(-BULLPEN.from)];

/** The gate onto the field, behind the mounds: running positions of its hinge and its latch. */
export const penGate = (team: 0 | 1): { hinge: number; latch: number } => {
  const [from, to] = penEnds(team);
  const [end, inward] = team === 1 ? [to, -1] : [from, 1];
  const hinge = end + inward * GATE_FROM_END;
  return { hinge, latch: hinge + inward * GATE_WIDTH };
};

interface Frame {
  x: number;
  z: number;
  along: GroundPoint;
  out: GroundPoint;
}

const frameOf = (team: 0 | 1): Frame => {
  const [from, to] = penEnds(team);
  const { x, z, nx, nz } = wallAt((from + to) / 2);
  const side = sideOf(team);
  return { x, z, along: [-nz * side, nx * side], out: [nx, nz] };
};
const FRAMES = [frameOf(0), frameOf(1)] as const;

export const penPoint = (team: 0 | 1, { along, out }: PenSpot): GroundPoint => {
  const f = FRAMES[team];
  return [f.x + f.along[0] * along + f.out[0] * out, f.z + f.along[1] * along + f.out[1] * out];
};

export const penSpotAt = (team: 0 | 1, [x, z]: GroundPoint): PenSpot => {
  const f = FRAMES[team];
  const [dx, dz] = [x - f.x, z - f.z];
  return {
    along: dx * f.along[0] + dz * f.along[1],
    out: dx * f.out[0] + dz * f.out[1],
  };
};

const heading = ([x, z]: GroundPoint): number => Math.atan2(x, z);
const back = ([x, z]: GroundPoint): GroundPoint => [-x, -z];

/** Which way people in the pen face. */
export const penYaw = (team: 0 | 1, toward: "plate" | "rubber" | "field"): number => {
  const { along, out } = FRAMES[team];
  if (toward === "rubber") return heading(along);
  return heading(back(toward === "plate" ? along : out));
};

/** A step inside the gate, and a step outside it on the warning track. */
export const gateSteps = (team: 0 | 1): { inside: GroundPoint; outside: GroundPoint } => {
  const { hinge, latch } = penGate(team);
  const middle = (hinge + latch) / 2;
  return { inside: offsetPoint(middle, 1.1), outside: offsetPoint(middle, -1.2) };
};

const ease = (k: number): number => {
  const t = Math.min(1, Math.max(0, k));
  return t * t * (3 - 2 * t);
};

/** Along the pen, relative to the rubber: where the mound begins, is level, and ends. */
const RISES_FROM = -3.3;
const LEVEL_FROM = -0.35;
const LEVEL_TO = 0.75;
const ENDS_AT = 2.1;
/** Across the pen: one wide mound carries both rubbers. */
const MOUND_OUT = { from: 1.3, level: [1.95, 5.85], to: 6.6 } as const;

/** Metres above the floor of the pen. */
export const penMoundHeight = ({ along, out }: PenSpot): number => {
  const s = along - RUBBER_ALONG;
  if (s <= RISES_FROM || s >= ENDS_AT || out <= MOUND_OUT.from || out >= MOUND_OUT.to) return 0;
  const front = (s - RISES_FROM) / (LEVEL_FROM - RISES_FROM);
  const behind = (ENDS_AT - s) / (ENDS_AT - LEVEL_TO);
  const near = (out - MOUND_OUT.from) / (MOUND_OUT.level[0] - MOUND_OUT.from);
  const far = (MOUND_OUT.to - out) / (MOUND_OUT.to - MOUND_OUT.level[1]);
  return MOUND_HEIGHT * Math.min(ease(front), ease(behind)) * ease(near) * ease(far);
};

/** Metres from the edge of the pen's dirt: negative on it, positive on the grass. */
export const penDirt = ({ along, out }: PenSpot): number => {
  const box = (a: number, b: number, c: number, d: number): number =>
    Math.max(a - along, along - b, c - out, out - d);
  const mound = box(PEN.rubber + RISES_FROM - 0.3, PEN.rubber + ENDS_AT, 1.15, 6.7);
  const plates = PEN.lanes.map(
    (lane) => Math.hypot((along - (PEN.plate - 0.5)) / 1.35, out - lane) - 4.2 * FT,
  );
  // Nothing grows where people sit, lean and walk all summer.
  const bench = box(PEN.bench.from - 0.6, PEN.bench.to + 0.9, PEN.bench.out - 1, 9);
  return Math.min(mound, bench, ...plates);
};

/** Nothing nearer to home plate than this is in a bullpen, metres. */
const NEAREST = 95;

/** Height of a pen's mound at a place on the ground, for anyone and anything standing there. */
export const penGround = (x: number, z: number): number => {
  if (x * x + z * z < NEAREST * NEAREST) return 0;
  return penMoundHeight(penSpotAt(x < 0 ? 0 : 1, [x, z]));
};

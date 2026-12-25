import type { ArmGoal } from "../arms";
import celebrating from "./celebrating.json";
import { keysOf, type Take, type TakeKeys, unpack } from "./people";

/**
 * People cheering, clapping, sulking, jumping up and down and greeting each other. Baked by
 * `packages/scene3d/scripts/motion/recorded/celebrating.py`; `LICENSES.md` says who was recorded.
 */
const { clips } = celebrating;
type Kind = keyof typeof clips;
interface Stored {
  seconds: number;
  width: number;
  rows: string;
  /** When the two hands meet. */
  touch?: number;
}

const takes = new Map<string, Take & { touch: number }>();
const takeOf = (kind: Kind, nth: number) => {
  const all = clips[kind] as Stored[];
  const n = nth % all.length;
  const id = `${kind}${n}`;
  let take = takes.get(id);
  if (!take) {
    const { seconds, rows, width, touch = 0 } = all[n];
    takes.set(id, (take = { seconds, rows: unpack(rows, width), touch }));
  }
  return take;
};

/** `settle` is how long it takes to come out of a relaxed stance and go back into it. */
export const celebratingTake = (
  kind: Kind,
  nth: number,
  settle?: number,
): TakeKeys & { touch: number } => {
  const take = takeOf(kind, nth);
  return { ...keysOf(take, { settle }), touch: take.touch };
};

/** The right arm at the moment two people take each other's hand. */
export const greetingArm = (): ArmGoal => {
  const { armR, touch } = celebratingTake("handshake", 0, 0);
  return armR.reduce((best, now) =>
    Math.abs(now[0] - touch) < Math.abs(best[0] - touch) ? now : best,
  )[1];
};

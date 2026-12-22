import type { ArmGoal } from "../arms";
import { celebratingTake, greetingArm } from "../recorded/celebrating";
import type { TakeKeys } from "../recorded/people";
import type { ClipBuilder } from "./shared";

/** What players do about a home run, a win or a loss, all of it as real people were recorded. */

const nth = (style: number): number => Math.round(style * 16);

/** Fists pumped, arms thrown up, or bouncing with both arms going: everyone has their own way. */
export const celebrate: ClipBuilder = ({ style }) => {
  // The first cheer only holds its arms up: that one is for `hop`.
  const { touch: _touch, ...take } = celebratingTake("cheer", 1 + (nth(style) % 2));
  return { ...take, loop: true, markers: {}, gripL: [[0, 0.9]], gripR: [[0, 0.95]] };
};

/** Half the time between two claps, and how much further apart than recorded the hands go. */
const BEAT = 0.25;
const HEARTY = 2.4;

/** The people recorded clapped politely. Hands still meet where they met, but swing wider. */
const applaud = (keys: TakeKeys["armL"], out: 1 | -1): TakeKeys["armL"] => {
  const [first, last] = [keys[0][0], keys[keys.length - 1][0]];
  return keys.map(([t, goal]) => {
    const near = keys.filter(([other]) => Math.abs(other - t) <= BEAT);
    const closed = Math.min(...near.map(([, { at }]) => at[0] * out));
    const wider = Math.min(0.16, (goal.at[0] * out - closed) * (HEARTY - 1));
    // Nothing extra at either end, so that it goes round.
    const apart = wider * Math.min(1, (t - first) / BEAT, (last - t) / BEAT);
    const [x, y, z] = goal.at;
    return [t, { ...goal, at: [x + apart * out, y, z] }] as const;
  });
};

export const clap: ClipBuilder = ({ style }) => {
  const { touch: _touch, ...take } = celebratingTake("clap", nth(style));
  const [armL, armR] = [applaud(take.armL, 1), applaud(take.armR, -1)];
  return { ...take, armL, armR, loop: true, markers: {}, gripL: [[0, 0.12]], gripR: [[0, 0.12]] };
};

/** Hands on hips, a hung head, arms thrown open at the unfairness of it. */
export const dejected: ClipBuilder = ({ style }) => {
  const { touch: _touch, ...take } = celebratingTake("dejected", nth(style));
  return { ...take, loop: false, markers: {}, gripL: [[0, 0.4]], gripR: [[0, 0.4]] };
};

/** When the first cheer has both arms in the air. */
const UP = { from: 1.5, to: 3.3 };

/** That part of the arms' movement, there and back again once in `duration`. */
const thrownUp = (keys: TakeKeys["armL"], duration: number): TakeKeys["armL"] => {
  const raised = keys.filter(([t]) => t >= UP.from && t <= UP.to);
  const there = raised.map(([, goal], i) => [i, goal] as const);
  const back = there.slice(0, -1).reverse();
  const round = [...there, ...back].map(([, goal]) => goal);
  return round.map((goal, i) => [(duration * i) / (round.length - 1), goal] as const);
};

/** Jumping up and down on the spot. Every second person has their arms in the air. */
export const hop: ClipBuilder = ({ style }) => {
  const { touch: _touch, ...take } = celebratingTake("hop", nth(style), 0);
  if (nth(style) % 2) {
    const { armL, armR } = celebratingTake("cheer", 0, 0);
    Object.assign(take, {
      armL: thrownUp(armL, take.duration),
      armR: thrownUp(armR, take.duration),
    });
  }
  return { ...take, loop: true, markers: {}, gripL: [[0, 0.7]], gripR: [[0, 0.7]] };
};

const meeting =
  (kind: "high_five" | "handshake", settle: number, grip: number): ClipBuilder =>
  ({ style }) => {
    const { touch, ...take } = celebratingTake(kind, nth(style), settle);
    return {
      ...take,
      loop: false,
      markers: { touch },
      reach: { marker: "touch", with: "throwing", before: 0.3, after: 0.25 },
      gripL: [[0, 0.45]],
      gripR: [
        [0, 0.4],
        [Math.max(0.1, touch - 0.25), 0.05],
        [touch, grip],
        [touch + 0.2, grip],
        [take.duration, 0.4],
      ],
    };
  };

export const highFive = meeting("high_five", 0.35, 0.05);
export const handshake = meeting("handshake", 0.3, 0.4);

/** How a hand is held out, all the way along a line of teammates. */
export const GREETING: { arm: ArmGoal; held: number } = { arm: greetingArm(), held: 0.85 };

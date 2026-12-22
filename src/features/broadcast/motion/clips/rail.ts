import { pin } from "../clip";
import { type HabitKind, habitTakes, standingHabit } from "../recorded/habits";
import { paced, paceOf, recordedTake, type TakeKeys } from "../recorded/people";
import type { Keys } from "../tracks";
import { HANDS_ON_RAIL } from "./railSpot";
import type { AuthoredClip, ClipBuilder, ClipContext } from "./shared";

/**
 * Leaning on the dugout rail to watch or to chat. Nobody was recorded leaning on anything, so the
 * pose is authored; the balance, the glances and the nods under it are those of real people.
 */
const BENT = { pelvis: [0, -0.055, -0.13], hips: [0, 23, 0], chest: [0, 17, 0] } as const;
/** Someone propped on both arms sways less than someone standing free. */
const STEADIED = 0.95;

const bent = (keys: Keys, by: readonly number[]): Keys => {
  const [, ...rest] = keys[0];
  return keys.map(([t, ...row]) => [
    t,
    ...row.map((v, i) => rest[i] + by[i] + (v - rest[i]) * STEADIED),
  ]);
};

const leaning = (
  take: TakeKeys,
  { style, height: tall = 1 }: ClipContext,
  loop: boolean,
): AuthoredClip => {
  const [height, ahead] = [HANDS_ON_RAIL.height / tall, HANDS_ON_RAIL.ahead / tall];
  // One hand lies over the other, not always the same one.
  const over = style > 0.5 ? 0.035 : 0;
  const left = pin("l", [0.07, height + over, ahead + over], {
    elbow: [0.9, -0.5, -0.2],
    turn: 70,
    flex: 20,
  });
  const right = pin("r", [-0.07, height + 0.035 - over, ahead + 0.035 - over], {
    elbow: [0.9, -0.5, -0.2],
    turn: 70,
    flex: 20,
  });
  const times = take.pelvis
    .filter((_, i, all) => i % 3 === 0 || i === all.length - 1)
    .map(([t]) => t);
  const { pelvis, hips, chest } = take;
  return {
    duration: take.duration,
    loop,
    markers: {},
    pelvis: bent(pelvis, BENT.pelvis),
    hips: bent(hips, BENT.hips),
    chest: bent(chest, BENT.chest),
    look: take.look,
    footL: [take.footL[0]],
    footR: [take.footR[0]],
    armL: times.map((t) => [t, left]),
    armR: times.map((t) => [t, right]),
    gripL: [[0, 0.45]],
    gripR: [[0, 0.45]],
  };
};

export const railLean: ClipBuilder = (context) =>
  leaning(
    paced(recordedTake("stand", Math.round(context.style * 16)), paceOf(context.style)),
    context,
    true,
  );
const chatting =
  (kind: HabitKind): ClipBuilder =>
  (context) => {
    const { style } = context;
    const nth = Math.min(habitTakes(kind).length - 1, Math.floor(style * habitTakes(kind).length));
    return leaning(standingHabit(kind, nth), context, false);
  };
export const railTalkLeft = chatting("talk_left");
export const railTalkRight = chatting("talk_right");
export const railListenLeft = chatting("listen_left");
export const railListenRight = chatting("listen_right");

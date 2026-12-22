import { getMotionInfo } from "@feat/broadcast/motion";
import type { MotionName } from "@feat/broadcast/motion/types";

import type { ActorDraft } from "./actorDraft";
import type { Cosmetic } from "./cosmetic";
import { cosmeticFor } from "./cosmetic";

/** Neighbours in the dugout who pass the time talking. */

type Way = "left" | "right";
const CHATTING = 0.6;
const LAUGHING = 0.35;
/** Shorter than this, nobody would see it was a conversation. */
const WORTH_SAYING = 4;

/** Which side of `a` the other one is on, in the words of the recordings. */
const wayTo = (a: ActorDraft, b: ActorDraft, t: number): Way => {
  const { at, yaw } = a.where(t);
  const other = b.where(t).at;
  const left = (other[0] - at[0]) * Math.cos(yaw) - (other[1] - at[1]) * Math.sin(yaw) > 0;
  // People who sit the other way round play every recording mirrored.
  return left === (a.mirrored ? false : true) ? "left" : "right";
};

type Posture = "stand" | "sit_bench" | "rail_lean";
const say = (what: "talk" | "listen", way: Way, posture: Posture): MotionName => {
  if (posture === "stand") return `${what}_${way}`;
  return posture === "sit_bench" ? `sit_${what}_${way}` : `rail_${what}_${way}`;
};

/** One of a pair speaks while the other listens, then they swap; now and then it ends in a laugh. */
const converse = (
  pair: readonly [ActorDraft, ActorDraft],
  { vary, rest, from, until }: { vary: Cosmetic; rest: Posture; from: number; until: number },
): void => {
  let t = from;
  for (let turn = vary.chance(0.5) ? 1 : 0; until - t > WORTH_SAYING; turn += 1) {
    const [speaker, listener] = turn % 2 ? [pair[1], pair[0]] : pair;
    const talk = say("talk", wayTo(speaker, listener, t), rest);
    const style = vary.next();
    const seconds = getMotionInfo(talk, { style }).duration;
    speaker.act(talk, t, { style, until, then: rest });
    const nods = say("listen", wayTo(listener, speaker, t), rest);
    listener.act(nods, t + 0.2, { style: vary.next(), until: t + seconds, then: rest });
    t += seconds + vary.range(0.1, 0.8);
    if (rest === "rail_lean" || !vary.chance(LAUGHING) || until - t < WORTH_SAYING) continue;
    const laugh: MotionName = rest === "sit_bench" ? "sit_laugh" : "habit_laugh";
    pair.forEach((one, i) => one.act(laugh, t + i * 0.35, { style: i * 0.9, until, then: rest }));
    return;
  }
};

/** Pairs along a row of the dugout, each with a chance of being deep in conversation. */
export const chatter = (
  row: readonly (ActorDraft | null)[],
  { seed, rest, from, until }: { seed: string; rest: Posture; from: number; until: number },
): void => {
  for (let i = 0; i + 1 < row.length; i += 2) {
    const vary = cosmeticFor(`chat:${seed}:${rest}:${i}`);
    const [one, other] = [row[i], row[i + 1]];
    if (!one || !other || !vary.chance(CHATTING)) continue;
    converse([one, other], { vary, rest, from: from + vary.range(-2, 1.5), until });
  }
};

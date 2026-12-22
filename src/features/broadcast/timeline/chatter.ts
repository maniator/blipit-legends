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

const say = (what: "talk" | "listen", way: Way, seated: boolean): MotionName =>
  seated ? `sit_${what}_${way}` : `${what}_${way}`;

/** One of a pair speaks while the other listens, then they swap; now and then it ends in a laugh. */
const converse = (
  pair: readonly [ActorDraft, ActorDraft],
  { vary, from, until }: { vary: Cosmetic; from: number; until: number },
): void => {
  const seated = pair[0].track.segments[0].motion === "sit_bench";
  const rest: MotionName = seated ? "sit_bench" : "stand";
  let t = from;
  for (let turn = vary.chance(0.5) ? 1 : 0; until - t > WORTH_SAYING; turn += 1) {
    const [speaker, listener] = turn % 2 ? [pair[1], pair[0]] : pair;
    const talk = say("talk", wayTo(speaker, listener, t), seated);
    const style = vary.next();
    const seconds = getMotionInfo(talk, { style }).duration;
    speaker.act(talk, t, { style, until, then: rest });
    const nods = say("listen", wayTo(listener, speaker, t), seated);
    listener.act(nods, t + 0.2, { style: vary.next(), until: t + seconds, then: rest });
    t += seconds + vary.range(0.1, 0.8);
    if (!vary.chance(LAUGHING) || until - t < WORTH_SAYING) continue;
    const laugh: MotionName = seated ? "sit_laugh" : "habit_laugh";
    pair.forEach((one, i) => one.act(laugh, t + i * 0.35, { style: i * 0.9, until, then: rest }));
    return;
  }
};

/** Pairs along a row of the dugout, each with a chance of being deep in conversation. */
export const chatter = (
  row: readonly ActorDraft[],
  { seed, from, until }: { seed: string; from: number; until: number },
): void => {
  for (let i = 0; i + 1 < row.length; i += 2) {
    const vary = cosmeticFor(`chat:${seed}:${i}`);
    if (!vary.chance(CHATTING)) continue;
    converse([row[i], row[i + 1]], { vary, from: from + vary.range(-2, 1.5), until });
  }
};

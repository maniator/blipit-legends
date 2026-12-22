import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";

import type { ActorDraft } from "./actorDraft";

/** Neighbours in the dugout who pass the time talking. */

type Way = "left" | "right";
const CHATTING = 0.6;
const LAUGHING = 0.3;
/** Shorter than this, nobody would see it was a conversation. */
const WORTH_SAYING = 4;
/** Seconds kept free for a laugh before they have to look up at the play. */
const LAUGH = 3.5;

/** Which side of `a` the other one is on, in the words of the recordings. */
const wayTo = (a: ActorDraft, b: ActorDraft, t: number): Way => {
  const { at, yaw } = a.where(t);
  const other = b.where(t).at;
  const left = (other[0] - at[0]) * Math.cos(yaw) - (other[1] - at[1]) * Math.sin(yaw) > 0;
  // People who sit the other way round play every recording mirrored.
  return left === (a.mirrored ? false : true) ? "left" : "right";
};

type Posture = "sit_bench" | "rail_lean";
const say = (what: "talk" | "listen", way: Way, posture: Posture): MotionName =>
  posture === "sit_bench" ? `sit_${what}_${way}` : `rail_${what}_${way}`;

interface Turn {
  vary: Cosmetic;
  rest: Posture;
  from: number;
  until: number;
  /** Whether it may end in laughter. */
  laughs: boolean;
}

/**
 * One of a pair speaks while the other listens, then they swap. Now and then it ends in a laugh,
 * which is what this returns.
 */
const converse = (
  pair: readonly [ActorDraft, ActorDraft],
  { vary, rest, from, until, laughs }: Turn,
): boolean => {
  const laughing = laughs && rest === "sit_bench" && vary.chance(LAUGHING);
  const ends = laughing ? until - LAUGH : until;
  let t = from;
  for (let turn = vary.chance(0.5) ? 1 : 0; ends - t > WORTH_SAYING; turn += 1) {
    const [speaker, listener] = turn % 2 ? [pair[1], pair[0]] : pair;
    const talk = say("talk", wayTo(speaker, listener, t), rest);
    const style = vary.next();
    const seconds = getMotionInfo(talk, { style }).duration;
    speaker.act(talk, t, { style, until: ends, then: rest });
    const nods = say("listen", wayTo(listener, speaker, t), rest);
    listener.act(nods, t + 0.2, {
      style: vary.next(),
      until: Math.min(ends, t + seconds) + vary.range(0.15, 0.6),
      then: rest,
    });
    t += seconds + vary.range(0.1, 0.8);
  }
  if (!laughing || t === from) return false;
  const joke = Math.min(t, ends);
  pair.forEach((one, i) =>
    one.act("sit_laugh", joke + i * 0.35, { style: vary.next(), until, then: rest }),
  );
  return true;
};

/** Pairs along a row of the dugout, each with a chance of being deep in conversation. */
export const chatter = (
  row: readonly (ActorDraft | null)[],
  { seed, laughs, ...turn }: { seed: string } & Omit<Turn, "vary">,
): void => {
  const { rest, from } = turn;
  let mayLaugh = laughs;
  for (let i = 0; i + 1 < row.length; i += 2) {
    const vary = cosmeticFor(`chat:${seed}:${rest}:${i}`);
    const [one, other] = [row[i], row[i + 1]];
    if (!one || !other || !vary.chance(CHATTING)) continue;
    const start = from + vary.range(-2, 1.5);
    // Not everybody falls silent at once.
    const until = turn.until - vary.range(0, 1.8);
    // One laughing pair is company; three at once would be a sitcom.
    if (converse([one, other], { ...turn, vary, from: start, until, laughs: mayLaugh }))
      mayLaugh = false;
  }
};

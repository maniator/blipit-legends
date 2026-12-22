import type { FaceCue, MouthAct, MouthHabit } from "@feat/broadcast/renderer/types";

import { trait } from "../traits";

/** Lips and jaw for gum, seeds, spitting and talk. Pure: the same moment is always the same. */

export type MouthShape =
  | "open"
  | "chew"
  | "press"
  | "smile"
  | "frown"
  | "pucker"
  | "puff"
  | "squint";
type Mouth = Partial<Record<MouthShape, number>>;

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const smooth = (from: number, to: number, value: number): number => {
  const k = clamp((value - from) / (to - from));
  return k * k * (3 - 2 * k);
};
const wave = (cycles: number) => 0.5 + 0.5 * Math.sin(cycles * 2 * Math.PI);

/** The lips let go of a popped bubble this quickly. */
const POP = 0.09;

/** 0 no bubble … 1 as big as it gets; 0 again once it has popped. */
export const bubbleSize = ({ at, seconds }: MouthAct): number =>
  at <= 0.25 || at >= seconds ? 0 : Math.pow((at - 0.25) / (seconds - 0.25), 0.75);

const bubble = (act: MouthAct): Mouth => {
  const { at, seconds } = act;
  const lips = smooth(0, 0.3, at) * (1 - smooth(seconds, seconds + POP, at));
  const pulledIn =
    smooth(seconds, seconds + 0.1, at) * (1 - smooth(seconds + 0.3, seconds + 0.6, at));
  return { pucker: 0.85 * lips, puff: 0.3 * lips * wave(at * 0.9), open: 0.3 * pulledIn };
};

const spit = ({ at }: MouthAct, size: number): Mouth => {
  const lips = smooth(-0.45, -0.12, at) * (1 - smooth(0.06, 0.25, at));
  const push = smooth(-0.3, -0.04, at) * (1 - smooth(-0.02, 0.06, at));
  return {
    pucker: size * lips,
    puff: 0.55 * size * push,
    press: 0.5 * smooth(0.1, 0.3, at) * (1 - smooth(0.5, 0.9, at)),
  };
};

/** Syllables of uneven weight, in phrases with a breath between them. */
const talk = (id: string, { at }: MouthAct): Mouth => {
  const own = trait(id, "voice");
  const phrase = smooth(-0.35, 0.05, Math.sin(at * (1.5 + own * 0.5) + own * 9) + 0.35);
  const beat = at * (3.6 + own);
  const weight = 0.35 + 0.65 * trait(id, `word:${Math.floor(beat)}`);
  const syllable = Math.sin((beat % 1) * Math.PI);
  return {
    open: phrase * weight * syllable * 0.55,
    pucker: phrase * (trait(id, `round:${Math.floor(beat)}`) > 0.7 ? 0.45 : 0) * syllable,
    smile: 0.18 * phrase,
  };
};

/** With the lips almost shut, like every smile here: an open mouth is a black hole. */
const laugh = ({ at, seconds }: MouthAct): Mouth => {
  const much = smooth(0.3, 1.2, at) * (1 - smooth(seconds - 2.5, seconds - 0.6, at));
  return {
    smile: 0.9 * much,
    frown: -much,
    squint: 0.6 * much,
    open: much * (0.06 + 0.1 * wave(at * 4.1)),
  };
};

/** Gum is worked slowly and wide, for a while at a time; seeds are cracked in quick small bites. */
const chew = (id: string, kind: "gum" | "seeds", time: number): Mouth => {
  const own = trait(id, "bout");
  const bout = clamp(Math.sin(time * 0.37 + own * 6.3) * 4 + (kind === "gum" ? 2.6 : 1));
  const pace = kind === "gum" ? 1.2 + 0.35 * own : 2.3 + 0.5 * own;
  const bite = time * pace;
  const size = kind === "gum" ? 1.25 : 0.6;
  return {
    open: bout * size * 0.18 * wave(bite),
    chew: bout * size * 0.38 * wave(bite + 0.17),
    press: kind === "seeds" ? 0.2 * bout : 0,
  };
};

const ACTS = {
  bubble: (_id: string, act: MouthAct) => bubble(act),
  spit: (_id: string, act: MouthAct) => spit(act, 1),
  shell: (_id: string, act: MouthAct) => spit(act, 0.7),
  talk,
  laugh: (_id: string, act: MouthAct) => laugh(act),
};

export interface MouthNow {
  shapes: Mouth;
  /** 0 … 1: how much the mood's own mouth gives way. */
  takes: number;
}

export const mouthAt = (
  id: string,
  { chewing, act }: MouthHabit,
  { mood, intensity, time }: Pick<FaceCue, "mood" | "intensity" | "time">,
): MouthNow => {
  if (act && act.kind !== "talk" && act.kind !== "laugh" && mood === "shouting")
    return { shapes: {}, takes: 0 };
  if (act) {
    const early =
      act.kind === "spit" || act.kind === "shell"
        ? smooth(-0.5, -0.2, act.at) * (1 - smooth(0.4, 0.9, act.at))
        : 1;
    return { shapes: ACTS[act.kind](id, act), takes: 0.85 * early };
  }
  if (!chewing || mood === "shouting") return { shapes: {}, takes: 0 };
  const shapes = chew(id, chewing, time);
  const share = 1 - 0.5 * intensity;
  for (const name of Object.keys(shapes) as MouthShape[]) shapes[name] = shapes[name]! * share;
  return { shapes, takes: 0 };
};

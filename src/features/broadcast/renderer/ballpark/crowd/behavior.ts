import type { CrowdReaction } from "@feat/broadcast/timeline/types";

import { chooseWeighted, pick } from "../variety";
import { type Clip, type ClipName, CLIPS, ease, hold, type Moment } from "./clips";
import type { Person } from "./people";

/** What each spectator is doing at a moment in time, given the crowd reactions so far. */

export interface Reaction {
  kind: CrowdReaction;
  at: number;
  intensity: number;
  favors: 0 | 1 | null;
}

type Mind = Pick<Person, "supports" | "energy" | "party" | "friend">;

/** Seconds a reaction lasts at full strength. */
const LENGTH: Record<CrowdReaction, number> = {
  murmur: 6,
  anticipate: 7,
  cheer: 6.5,
  roar: 13,
  applause: 6,
  groan: 4.5,
  gasp: 2.6,
  boo: 5.5,
  stretch: 24,
};
export const LONGEST_REACTION = LENGTH.stretch * 1.7;

const IDLE: readonly ClipName[] = ["sit", "lap", "back", "crossed", "forward", "folded", "armOver", "drink", "snack", "phone", "photo", "talk" as ClipName, "point", "clap"]; // prettier-ignore
const IDLE_WEIGHTS = [17, 15, 13, 7, 9, 7, 4, 7, 6, 4, 1.2, 8, 1, 0.8];
const RISE = 0.42;

interface Spell {
  clip: Clip;
  start: number;
  end: number;
}

const idleSpell = (m: Mind, seed: number, time: number): { now: Spell; before: Clip } => {
  const length = 7 + pick(seed, 1) * 9;
  const offset = pick(seed, 2) * length;
  const slot = Math.floor((time + offset) / length);
  const clipIn = (n: number): Clip => {
    let name = IDLE[chooseWeighted(IDLE_WEIGHTS, pick(seed, n, 3))] as ClipName | "talk";
    if (name === "talk") name = m.friend === 0 ? "sit" : m.friend > 0 ? "talkLeft" : "talkRight";
    return CLIPS[name];
  };
  const start = slot * length - offset;
  return { now: { clip: clipIn(slot), start, end: start + length }, before: clipIn(slot - 1) };
};

const idle = (m: Mind, seed: number, time: number): Moment => {
  const { now, before } = idleSpell(m, seed, time);
  const t = time - now.start;
  const settle = 0.9;
  if (t < settle) {
    const base = hold(now.clip.home, t > settle / 2 ? now.clip.prop : before.prop);
    return { ...base, from: before.home, to: now.clip.home, mix: ease(t / settle) };
  }
  const left = now.end - time;
  const tempo = pick(seed, 4);
  const moment = now.clip.play(t - settle, tempo);
  // Come back to the starting pose before the next thing begins.
  if (left < 0.5)
    return { ...moment, from: nearer(moment), to: now.clip.home, mix: ease(1 - left / 0.5) };
  return moment;
};

const nearer = (m: Moment): string => (m.mix > 0.5 ? m.to : m.from);

const some = (options: Partial<Record<ClipName, number>>, t: number): ClipName => {
  const names = Object.keys(options) as ClipName[];
  return names[chooseWeighted(Object.values(options), t)]!;
};

/** How one person takes a piece of news, or null if they carry on as they were. */
export const respond = (m: Mind, r: Reaction, dice: number, style: number): ClipName | null => {
  const happy = r.favors === null || m.supports === r.favors;
  const hurt = r.favors !== null && m.supports !== null && m.supports !== r.favors;
  const keen = m.energy * 0.6 + r.intensity * 0.65;
  const joins = dice < keen;
  switch (r.kind) {
    case "roar":
      if (happy || (m.supports === null && dice < 0.6)) {
        if (dice > keen + 0.45) return "clap";
        return some(
          { jump: 24 * keen, armsUp: 26, pump: 17, clapHigh: 16, standClap: 20, wave: 4 },
          style,
        );
      }
      return some(
        { handsOnHead: 22, palmsOut: 14, slump: 26, folded: 20, standGasp: 6, back: 12 },
        style,
      );
    case "cheer":
      if (hurt)
        return dice < 0.35 ? some({ slump: 20, folded: 40, back: 30, palmsOut: 6 }, style) : null;
      if (!joins) return dice < keen + 0.3 ? "clap" : null;
      return some(
        { standClap: 34, armsUp: 13 * keen, pump: 13, clapHigh: 9, clap: 36, wave: 3 },
        style,
      );
    case "applause":
      if (hurt) return null;
      return dice < keen + 0.15 ? some({ clap: 70, standClap: 38 * r.intensity }, style) : null;
    case "groan":
      if (r.favors !== null && !hurt)
        return joins ? some({ clap: 60, standClap: 20, pump: 8 }, style) : null;
      return dice < keen + 0.2
        ? some({ slump: 38, handsOnHead: 16, palmsOut: 13, back: 20, folded: 18 }, style)
        : null;
    case "boo":
      if (r.favors !== null && !hurt) return null;
      return joins ? some({ jeer: 50, palmsOut: 30, handsOnHead: 5 }, style) : null;
    case "gasp":
      return dice < keen + 0.1
        ? some({ gasp: 40, standGasp: 22, stand: 20, forward: 20 }, style)
        : null;
    case "anticipate":
      if (dice > keen) return null;
      return r.intensity > 0.6
        ? some(
            { stand: 24, standClap: 26, standFolded: 8, standHips: 6, forward: 26, clapHigh: 8 },
            style,
          )
        : some({ forward: 60, clap: 26, stand: 8 }, style);
    case "murmur":
      if (dice > 0.4 || m.friend === 0) return null;
      return m.friend > 0 ? "talkLeft" : "talkRight";
    case "stretch":
      return dice < 0.93 ? "stretch" : "sit";
  }
};

const reactionSpell = (m: Mind, seed: number, r: Reaction): Spell | null => {
  const stamp = Math.round(r.at * 10);
  // Friends mostly make up their minds together, but not in step with one another.
  const dice = pick(m.party, stamp, 8) * 0.55 + pick(seed, stamp, 9) * 0.45;
  const name = respond(m, r, dice, pick(seed, stamp, 10));
  if (!name) return null;
  const quick = r.kind === "gasp" || r.kind === "roar" ? 0.55 : 1;
  const lag = (0.08 + pick(seed, stamp, 11) ** 1.6 * 1.15 + (1 - m.energy) * 0.35) * quick;
  const length =
    LENGTH[r.kind] * (0.45 + 0.55 * r.intensity) * (0.6 + pick(seed, stamp, 12) * 0.95);
  return { clip: CLIPS[name], start: r.at + lag, end: r.at + lag + length };
};

const act = (
  spell: Spell,
  before: Moment | Clip,
  after: Moment,
  time: number,
  tempo: number,
): Moment => {
  const t = time - spell.start;
  const left = spell.end - time;
  const { clip } = spell;
  const wasUp = "play" in before && before.standing;
  const origin = "play" in before ? before.home : nearer(before);
  const step = (from: string, to: string, mix: number): Moment => ({
    ...hold(to),
    from,
    to,
    mix: ease(mix),
  });
  const up = clip.standing && !wasUp;
  if (up && t < RISE) return step(origin, "rise", t / RISE);
  if (up && t < RISE * 2) return step("rise", clip.home, t / RISE - 1);
  if (!up && t < RISE) return step(origin, clip.home, t / RISE);
  if (left < RISE) return step(clip.standing ? "rise" : clip.home, nearer(after), 1 - left / RISE);
  if (clip.standing && left < RISE * 2) return step(clip.home, "rise", 2 - left / RISE);
  return clip.play(t - (up ? RISE * 2 : RISE), tempo);
};

/** `reactions` must be in time order. `still` holds poses instead of looping them. */
export const behave = (
  m: Mind,
  seed: number,
  time: number,
  reactions: readonly Reaction[],
  still = false,
): Moment => {
  const calm = idle(m, seed, still ? 0 : time);
  for (let i = reactions.length - 1; i >= 0; i--) {
    const spell = reactionSpell(m, seed, reactions[i]!);
    if (!spell || time < spell.start || time > spell.end) continue;
    if (still) {
      const poised = act(spell, calm, calm, time, 0);
      const settled = time - spell.start > RISE * 2 && spell.end - time > RISE * 2;
      return settled ? hold(spell.clip.home) : poised;
    }
    // Someone already on their feet for the last play does not sit down first.
    let before: Moment | Clip = calm;
    for (let j = i - 1; j >= 0; j--) {
      const last = reactionSpell(m, seed, reactions[j]!);
      if (last && last.start < spell.start && last.end > spell.start + RISE) {
        before = last.clip;
        break;
      }
    }
    return act(spell, before, calm, time, pick(seed, 5));
  }
  return calm;
};

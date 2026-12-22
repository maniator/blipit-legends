import type { CrowdReaction } from "@feat/broadcast/timeline/types";

import { chooseWeighted, pick } from "../variety";
import { type Clip, type ClipName, CLIPS, hold, type Moment } from "./clips";
import { ease, firstClap } from "./hands";
import { SONG_SECONDS } from "./lyrics";
import type { Person } from "./people";

/** What each spectator is doing at a moment in time, given the crowd reactions so far. */

/** Music the crowd can hear, on the same clock as the reactions. */
export interface Music {
  /** When the first note sounds, which can be a while after the announcement begins. */
  at: number;
  seconds: number;
  /** Seconds from the first note of each clap. */
  claps: readonly number[];
  sung: boolean;
  /** When it was cut short, if it was. */
  until?: number;
}

export interface Reaction {
  /** `rally` is clapping along with the organ. */
  kind: CrowdReaction | "rally" | "scramble";
  at: number;
  intensity: number;
  favors: 0 | 1 | null;
  /** What a `stretch` or `rally` keeps time with. */
  music?: Music;
  /** What this one person does, worked out beforehand: `clip` runs for `seconds` after `lag`. */
  part?: { clip: Clip; lag: number; seconds: number };
}

type Mind = Pick<Person, "supports" | "energy" | "party" | "friend">;

/** Seconds a reaction lasts at full strength. */
const LENGTH: Record<Reaction["kind"], number> = {
  murmur: 6,
  anticipate: 7,
  cheer: 6.5,
  roar: 13,
  applause: 6,
  groan: 4.5,
  gasp: 2.6,
  boo: 5.5,
  stretch: SONG_SECONDS,
  rally: 0,
  scramble: 0,
};
/** The song, with room for the announcement before it. */
export const LONGEST_REACTION = SONG_SECONDS + 25;

const IDLE: readonly ClipName[] = ["sit", "lap", "back", "crossed", "forward", "folded", "armOver", "drink", "snack", "phone", "photo", "talk" as ClipName, "point", "clap", "clapLow"]; // prettier-ignore
const IDLE_WEIGHTS = [17, 15, 13, 7, 9, 7, 4, 7, 6, 4, 1.2, 8, 1, 0.4, 0.6];
const RISE = 0.42;
/** Time set aside at each end of a spell for getting up or sitting down. */
export const SETTLE = RISE * 2;
/** Which of a person's numbers sets their tempo. */
const TEMPO = 5;

interface Spell {
  name: ClipName | "scramble";
  clip: Clip;
  /** When the news broke, or the music began; the person joins in a little later. */
  news: number;
  claps?: readonly number[];
  start: number;
  end: number;
}

type Idle = Pick<Spell, "clip" | "start" | "end">;

const idleSpell = (m: Mind, seed: number, time: number): { now: Idle; before: Clip } => {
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
  const moment = now.clip.play(t - settle, tempo, t);
  // Come back to the starting pose before the next thing begins.
  if (left < 0.5)
    return { ...moment, from: nearer(moment), to: now.clip.home, mix: ease(1 - left / 0.5) };
  return moment;
};

const nearer = (m: Moment): string => (m.mix > 0.5 ? m.to : m.from);
const isUp = (pose: string): boolean => !pose.startsWith("sit");
/** Shouts that show on the face. */
const LOUD = new Set<Spell["name"]>([
  "jump",
  "armsUp",
  "pump",
  "jeer",
  "standClap",
  "standClapLow",
  "clapHigh",
]);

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
        if (dice > keen + 0.45) return some({ clap: 1, clapLow: 1 }, style);
        return some(
          {
            jump: 24 * keen,
            armsUp: 26,
            pump: 17,
            clapHigh: 14,
            standClap: 16,
            standClapLow: 6,
            wave: 4,
          },
          style,
        );
      }
      return some(
        { handsOnHead: 12, palmsOut: 9, slump: 36, folded: 24, standGasp: 4, back: 15 },
        style,
      );
    case "cheer":
      if (hurt)
        return dice < 0.35 ? some({ slump: 20, folded: 40, back: 30, palmsOut: 6 }, style) : null;
      if (!joins) return dice < keen + 0.3 ? some({ clap: 1, clapLow: 1 }, style) : null;
      return some(
        {
          standClap: 22,
          standClapLow: 12,
          armsUp: 13 * keen,
          pump: 13,
          clapHigh: 9,
          clap: 21,
          clapLow: 15,
          wave: 3,
        },
        style,
      );
    case "applause":
      if (hurt) return null;
      return dice < keen + 0.15
        ? some(
            {
              clap: 40,
              clapLow: 30,
              standClap: 24 * r.intensity,
              standClapLow: 14 * r.intensity,
            },
            style,
          )
        : null;
    case "groan":
      if (r.favors !== null && !hurt)
        return joins ? some({ clap: 35, clapLow: 25, standClap: 20, pump: 8 }, style) : null;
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
            {
              stand: 24,
              standClap: 18,
              standClapLow: 8,
              standFolded: 8,
              standHips: 6,
              forward: 34,
            },
            style,
          )
        : some({ forward: 60, clap: 16, clapLow: 10, stand: 8 }, style);
    case "murmur":
      if (dice > 0.4 || m.friend === 0) return null;
      return m.friend > 0 ? "talkLeft" : "talkRight";
    case "rally":
      if (hurt || dice > 0.25 + 0.6 * m.energy) return null;
      return some({ rallyClap: 45, rallyClapLow: 33, rallyStand: 14 }, style);
    case "scramble":
      return null;
    case "stretch": {
      if (dice > 0.93) return null;
      if (m.friend !== 0 && style < 0.24) return m.friend > 0 ? "armLeft" : "armRight";
      return some(
        { sway: 32, songClap: 20, songClapLow: 12, songWave: 9, stretchOut: 5 },
        (style * 7.7) % 1,
      );
    }
  }
};

const reactionSpell = (m: Mind, seed: number, r: Reaction): Spell | null => {
  if (r.part) {
    const { clip, lag, seconds } = r.part;
    const start = r.at + lag;
    return { name: "scramble", clip, news: r.at, start, end: start + seconds };
  }
  const stamp = Math.round(r.at * 10);
  // Friends mostly make up their minds together, but not in step with one another.
  const dice = pick(m.party, stamp, 8) * 0.55 + pick(seed, stamp, 9) * 0.45;
  const name = respond(m, r, dice, pick(seed, stamp, 10));
  if (!name) return null;
  const quick = r.kind === "gasp" || r.kind === "roar" ? 0.55 : 1;
  const lag = (0.08 + pick(seed, stamp, 11) ** 1.6 * 1.15 + (1 - m.energy) * 0.35) * quick;
  const span = r.kind === "stretch" ? 1 : (0.45 + 0.55 * r.intensity) * 0.6;
  const length = LENGTH[r.kind] * span + pick(seed, stamp, 12) * LENGTH[r.kind] * (span < 1 ? 0.55 * r.intensity + 0.3 : 0.08); // prettier-ignore
  const spell = {
    name,
    clip: CLIPS[name],
    news: r.at,
    start: r.at + lag,
    end: r.at + lag + length,
  };
  return r.music ? withMusic(spell, r.music, seed) : spell;
};

/** Clappers, who should have their hands up just before their first clap. */
const ON_THE_BEAT = new Set<Spell["name"]>(["songClap", "songClapLow", "rallyClap", "rallyClapLow", "rallyStand"]); // prettier-ignore

/** Fits a spell to the music: people get ready while it is announced, and stop when it does. */
const withMusic = (spell: Spell, music: Music, seed: number): Spell | null => {
  const [early, late] = [pick(seed, 13), pick(seed, 14)];
  let start = spell.start + early * Math.max(0, music.at - spell.start - 2.5);
  if (ON_THE_BEAT.has(spell.name)) {
    const first = music.claps[firstClap(pick(seed, TEMPO), music.claps.length)];
    if (first === undefined) return null;
    start = Math.max(spell.start, music.at + first - SETTLE - 0.22 - 0.6 * early);
  }
  const last = music.sung ? music.seconds + 2 * late : (music.claps.at(-1) ?? 0) + 0.3 + late;
  let end = music.at + last + SETTLE;
  if (music.until !== undefined) {
    if (start > music.until) return null;
    end = Math.min(end, music.until + SETTLE + 0.1 + late);
  }
  end = Math.max(end, start + 2 * SETTLE + 0.05);
  return { ...spell, news: music.at, claps: music.claps, start, end };
};

const step = (from: string, to: string, mix: number): Moment => ({
  ...hold(to),
  from,
  to,
  mix: ease(mix),
});

/**
 * Plays a spell, starting from the pose the person was in and ending in the one they go to next.
 * Those two are only worked out near the ends, since they can depend on every earlier reaction.
 */
const act = (
  spell: Spell,
  before: () => Moment,
  after: () => Moment,
  time: number,
  tempo: number,
): Moment => {
  const t = time - spell.start;
  const left = spell.end - time;
  const { clip } = spell;
  if (t < SETTLE) {
    const origin = nearer(before());
    if (clip.standing === isUp(origin)) return step(origin, clip.home, t / RISE);
    return t < RISE ? step(origin, "rise", t / RISE) : step("rise", clip.home, t / RISE - 1);
  }
  if (left < SETTLE) {
    const next = nearer(after());
    const last = clip.last ?? clip.home;
    if (clip.standing === isUp(next)) return step(last, next, 2 - left / RISE);
    return left < RISE ? step("rise", next, 1 - left / RISE) : step(last, "rise", 2 - left / RISE);
  }
  const moment = clip.play(t - SETTLE, tempo, time - spell.news, spell.claps);
  // The first and last movements grow out of the starting pose and die away into it.
  if (moment.from === clip.home) moment.mix *= ease((Math.min(t, left) - SETTLE) / 0.18);
  if (moment.voice !== undefined || !LOUD.has(spell.name)) return moment;
  return { ...moment, ...shouting(time, tempo) };
};

/** Shouts: the mouth snaps open, holds the word and closes, with a breath before the next. */
const shouting = (time: number, tempo: number): Pick<Moment, "voice" | "round"> => {
  const length = 1.1 + 1.3 * ((tempo * 5.7) % 1);
  const at = (time + tempo * 40) % length;
  const held = ease(at / 0.12) * ease((length * 0.62 - at) / 0.25);
  const waver = 0.88 + 0.12 * Math.sin(at * 11 + tempo * 20);
  const loud = 0.45 + 0.5 * ((tempo * 9.1) % 1);
  return { voice: held * waver * loud, round: 0.2 + 0.6 * ((tempo * 3.3) % 1) };
};

/** `reactions` must be in time order. `still` holds poses instead of looping them. */
export const behave = (
  m: Mind,
  seed: number,
  time: number,
  reactions: readonly Reaction[],
  still = false,
): Moment => momentAt(m, seed, time, reactions, reactions.length - 1, still);

/** What someone does given the reactions up to and including number `last`. */
const momentAt = (
  m: Mind,
  seed: number,
  time: number,
  reactions: readonly Reaction[],
  last: number,
  still: boolean,
): Moment => {
  if (last < 0) return idle(m, seed, still ? 0 : time);
  const earlier = (at: number): Moment => momentAt(m, seed, at, reactions, last - 1, still);
  const spell = reactionSpell(m, seed, reactions[last]!);
  if (!spell || time < spell.start || time > spell.end) return earlier(time);
  const tempo = pick(seed, TEMPO);
  // Whatever was going on at each end decides whether to stand up, sit down or just carry on.
  const moment = act(
    spell,
    () => earlier(spell.start),
    () => earlier(spell.end),
    time,
    tempo,
  );
  if (!still) return moment;
  const settled = time - spell.start > RISE * 2 && spell.end - time > RISE * 2;
  return settled ? hold(spell.clip.home) : { ...moment, lift: 0 };
};

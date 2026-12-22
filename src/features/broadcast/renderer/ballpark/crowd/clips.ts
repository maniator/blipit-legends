/** Moment-by-moment poses. Pure functions of time, so pausing, seeking and replays just work. */

import { mouthAt, SONG, SONG_SECONDS } from "./lyrics";

export type Prop = "none" | "cup" | "phone" | "snack" | "finger";
export const PROP_PART: Record<Prop, number> = {
  none: -1,
  cup: 10,
  phone: 11,
  snack: 12,
  finger: 13,
};
export const TRAY_PART = 14;

export interface Moment {
  from: string;
  to: string;
  /** 0 is `from`, 1 is `to`. */
  mix: number;
  prop: Prop;
  /** Whether the head follows the play, or the pose decides where to look. */
  watching: boolean;
  /** Extra height, for bouncing on the spot. */
  lift: number;
  /** How far the mouth is open, from 0 to just under 1. */
  voice?: number;
  /** Shape of the lips: 0 spread wide, 0.5 relaxed, 1 pursed. */
  round?: number;
}

export const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export const hold = (pose: string, prop: Prop = "none", watching = true): Moment => ({
  from: pose,
  to: pose,
  mix: 0,
  prop,
  watching,
  lift: 0,
});

const between = (from: string, to: string, mix: number, base: Moment): Moment => ({
  ...base,
  from,
  to,
  mix,
});

/** Swings between two poses `rate` times a second. */
const alternate = (a: string, b: string, t: number, rate: number, base = hold(a)): Moment =>
  between(a, b, 0.5 - 0.5 * Math.cos(t * rate * Math.PI * 2), base);

/** Goes from `rest` to `reach`, stays, and returns, once every `period` seconds. */
const reach = (
  rest: string,
  out: string,
  t: number,
  period: number,
  stay: number,
  base: Moment,
): Moment => {
  const at = t % period;
  const go = 0.7;
  if (at < go) return between(rest, out, ease(at / go), base);
  if (at < go + stay) return between(rest, out, 1, base);
  return between(rest, out, 1 - ease((at - go - stay) / go), base);
};

export interface Clip {
  /** Pose the clip starts and ends in. */
  home: string;
  standing: boolean;
  prop?: Prop;
  /** `t` runs from when this person joined in, `news` from the event that set everyone off. */
  play(t: number, tempo: number, news: number): Moment;
}

const sitting = (home: string, play?: Clip["play"], prop?: Prop): Clip => ({
  home,
  standing: false,
  prop,
  play: play ?? (() => hold(home, prop)),
});
const upright = (home: string, play: Clip["play"], prop?: Prop): Clip => ({
  home,
  standing: true,
  prop,
  play,
});

export const CLIPS = {
  sit: sitting("sit"),
  lap: sitting("sit_lap"),
  back: sitting("sit_back"),
  crossed: sitting("sit_crossed"),
  forward: sitting("sit_forward"),
  folded: sitting("sit_arms_folded"),
  armOver: sitting("sit_arm_over"),
  drink: sitting(
    "sit_cup",
    (t) => reach("sit_cup", "sit_drink", t, 5.5, 1.3, hold("sit_cup", "cup", t % 5.5 > 2.7)),
    "cup",
  ),
  snack: sitting(
    "sit_snack",
    (t, k) => reach("sit_snack", "sit_bite", t, 2.7 + k, 0.5, hold("sit_snack", "snack")),
    "snack",
  ),
  phone: sitting("sit_phone", () => hold("sit_phone", "phone", false), "phone"),
  photo: sitting("sit_photo", () => hold("sit_photo", "phone"), "phone"),
  talkLeft: sitting("sit", (t, k) => talk("sit_talk_left", t, k)),
  talkRight: sitting("sit", (t, k) => talk("sit_talk_right", t, k)),
  point: sitting("sit", (t) => reach("sit", "sit_point", t, 4, 1.2, hold("sit"))),
  clap: sitting("sit_clap_open", (t, k) => clapping("sit_clap", t, k)),
  clapLow: sitting("sit_clap_low_open", (t, k) => clapping("sit_clap_low", t, k)),
  slump: sitting("sit_slump"),
  gasp: sitting("sit_gasp"),
  stand: upright("stand", () => hold("stand")),
  standFolded: upright("stand_folded", () => hold("stand_folded")),
  standHips: upright("stand_hips", () => hold("stand_hips")),
  standClap: upright("stand_clap_open", (t, k) => clapping("stand_clap", t, k)),
  standClapLow: upright("stand_clap_low_open", (t, k) => clapping("stand_clap_low", t, k)),
  clapHigh: upright("clap_high_open", (t, k) => clapping("clap_high", t, k)),
  armsUp: upright("arms_up", (t, k) => alternate("arms_up", "arms_up_low", t, 0.9 + k * 0.8)),
  jump: upright("arms_up_low", (t, k) => {
    const beat = (t * (1.5 + k * 0.5)) % 1;
    const air = Math.max(0, Math.sin(beat * Math.PI * 1.5));
    return {
      ...between("arms_up_low", "arms_up", air, hold("arms_up_low")),
      lift: beat < 0.667 ? air * 0.16 : 0,
    };
  }),
  pump: upright("pump_low", (t, k) => alternate("pump_low", "pump_high", t, 1.1 + k)),
  wave: upright("wave_in", (t, k) => alternate("wave_in", "wave_out", t, 1 + k * 0.5)),
  handsOnHead: upright("hands_on_head", () => hold("hands_on_head")),
  standGasp: upright("gasp", () => hold("gasp")),
  jeer: upright("jeer", (t, k) => alternate("jeer", "palms_out", t, 0.35 + k * 0.2)),
  palmsOut: upright("palms_out", () => hold("palms_out")),
  sway: upright("sway_left", (_t, k, news) => swaying("sway", k, news)),
  // An arm around the friend on that side.
  armLeft: upright("arm_left_left", (_t, k, news) => swaying("arm_left", k, news)),
  armRight: upright("arm_right_left", (_t, k, news) => swaying("arm_right", k, news)),
  stretchOut: upright("stretch_left", (t) => {
    const once = 1 / 0.24;
    if (t < once) return alternate("stretch_left", "stretch_right", t, 0.24);
    return between("stretch_left", "stand", ease(t - once), hold("stand"));
  }),
  songClap: upright("stand_clap_open", (_t, k, news) => songClap("stand_clap", k, news)),
  songClapLow: upright("stand_clap_low_open", (_t, k, news) => songClap("stand_clap_low", k, news)),
  songWave: upright("wave_in", (_t, k, news) => {
    const { bar, late } = songAt(news, k);
    const swing = 0.5 - 0.5 * Math.cos((bar - late * 0.15) * Math.PI);
    return between("wave_in", "wave_out", swing, singing(news, k, 0.9));
  }),
} satisfies Record<string, Clip>;

export type ClipName = keyof typeof CLIPS;

/** Another number from 0 to 1 for the same person. */
const own = (k: number, n: number): number => (k * (7.31 + n * 3.17) + n * 0.37) % 1;

/**
 * How far apart the hands are through one clap, from 0 to 1: they stay together for a moment, drift
 * open, and are thrown shut faster and faster.
 */
const stroke = (phase: number): number => {
  const [held, widest] = [0.17, 0.62];
  if (phase < held) return 0;
  if (phase < widest) return 1 - (1 - (phase - held) / (widest - held)) ** 2;
  return 1 - ((phase - widest) / (1 - widest)) ** 2.4;
};

/**
 * Applause, everyone in their own way: brisk little pats or slow wide claps, no two the same size,
 * at a pace that wanders, slows as they tire, and now and then stops for a breath.
 */
function clapping(pose: string, t: number, k: number): Moment {
  const keen = own(k, 1);
  const tires = 2.5 + 7 * own(k, 2);
  const spent = Math.max(0, t - tires);
  const paced = t - 0.3 * (spent + Math.exp(-spent) - 1);
  const count = own(k, 4) + paced * (2.3 + 1.9 * keen) + 0.35 * Math.sin(t * (0.6 + own(k, 3)) + k * 40); // prettier-ignore
  const n = Math.floor(count);
  // The faster somebody claps, the less room their hands have.
  const uneven = 0.75 + 0.25 * ((n * 0.618 + k * 13.7) % 1);
  const width = (1 - 0.6 * keen) * uneven * (1 - 0.35 * ease(spent / 4));
  const bout = 7 + 9 * own(k, 5);
  const into = (t + own(k, 6) * bout) % bout;
  const pause = own(k, 7) < 0.5 ? 0.9 : 0;
  const breath = pause ? ease(into / 0.3) * (1 - ease((into - bout + pause + 0.3) / 0.3)) : 1;
  const apart = stroke(count - n) * width * (0.12 + 0.88 * breath);
  return between(`${pose}_open`, `${pose}_shut`, 1 - apart, hold(pose));
}

/** Clapping along: hands meet on the second and third beats, as the organist asks. */
function songClap(pose: string, k: number, news: number): Moment {
  const { beat, late } = songAt(news, k);
  const song = beat - late * 0.22 - 0.05 * Math.sin(beat * 0.31 + k * 30);
  const bar = Math.floor(song / SONG.meter);
  const inBar = song - bar * SONG.meter;
  // Now and then somebody loses the beat and sits a bar out.
  const joins = (own(k, 6) * 97 + bar * 0.618) % 1 > 0.12;
  const gap = Math.min(Math.abs(inBar - 1), Math.abs(inBar - 2));
  const width = (0.55 + 0.45 * own(k, 7)) * (inBar > 1 && inBar < 2 ? 0.75 : 1);
  const apart = joins ? ease((gap - 0.07) / 0.4) ** 0.7 * width : 0.35;
  return between(`${pose}_open`, `${pose}_shut`, 1 - apart, singing(news, k, 0.75));
}

function talk(pose: string, t: number, k: number): Moment {
  const base = hold(pose, "none", false);
  const at = t % (5 + k * 3);
  if (at < 0.6) return between("sit", pose, ease(at / 0.6), base);
  // Nodding and gesturing: drift partway back and forth while turned to a friend.
  if (at < 4) {
    const said = Math.sin(at * (15 + k * 6)) + 0.7 * Math.sin(at * (9.3 + k * 3) + 2);
    const mouth = { voice: Math.max(0, said) * 0.3, round: 0.5 + 0.4 * Math.sin(at * 6.1 + k * 9) };
    return between(pose, "sit", 0.09 + 0.09 * Math.sin(at * (3 + k * 2)), { ...base, ...mouth });
  }
  return between(pose, "sit", ease((at - 4) / 0.6), at > 4.4 ? hold("sit") : base);
}

function songAt(news: number, k: number): { beat: number; bar: number; late: number } {
  const beat = Math.max(0, (news * SONG.bpm) / 60);
  return { beat, bar: beat / SONG.meter, late: ((k * 7.3) % 1) - 0.35 };
}

/** One lean to each side every two bars. Whole rows go the same way, but nobody is exact. */
function swaying(pose: "sway" | "arm_left" | "arm_right", k: number, news: number): Moment {
  const { bar, late } = songAt(news, k);
  const swing = Math.sin((bar - late * 0.12) * Math.PI) * (0.55 + 0.45 * k);
  return between(`${pose}_left`, `${pose}_right`, 0.5 + 0.5 * swing, singing(news, k, 0.85));
}

/** Mouths shape the words, a touch early or late; some people only mumble along. */
function singing(news: number, k: number, share: number): Moment {
  const base = hold("stand");
  if (news < 0 || news > SONG_SECONDS || own(k, 8) > share) return base;
  const { beat, late } = songAt(news, k);
  const { open, round } = mouthAt(beat - late * 0.14);
  return { ...base, voice: open * (0.5 + 0.45 * own(k, 9)), round };
}

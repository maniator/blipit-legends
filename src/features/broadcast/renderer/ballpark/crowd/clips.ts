/** Moment-by-moment poses. Pure functions of time, so pausing, seeking and replays just work. */

import { STRETCH } from "@feat/broadcast/audio/organ/repertoire/ceremony";

export type Prop = "none" | "cup" | "phone" | "snack" | "finger";
export const PROP_PART: Record<Prop, number> = {
  none: -1,
  cup: 10,
  phone: 11,
  snack: 12,
  finger: 13,
};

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
}

/** The stretch tune, "Take Me Out to the Ball Game", so bodies keep time with the organ. */
export const SONG = { bpm: STRETCH[0]!.bpm, meter: 3, bars: 32 } as const;
export const SONG_SECONDS = (SONG.bars * SONG.meter * 60) / SONG.bpm;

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
  clap: sitting("sit_clap_open", (t, k) =>
    alternate("sit_clap_open", "sit_clap_shut", t, 2.3 + k * 1.3),
  ),
  slump: sitting("sit_slump"),
  gasp: sitting("sit_gasp"),
  stand: upright("stand", () => hold("stand")),
  standFolded: upright("stand_folded", () => hold("stand_folded")),
  standHips: upright("stand_hips", () => hold("stand_hips")),
  standClap: upright("stand_clap_open", (t, k) =>
    alternate("stand_clap_open", "stand_clap_shut", t, 2.3 + k * 1.4),
  ),
  clapHigh: upright("clap_high_open", (t, k) =>
    alternate("clap_high_open", "clap_high_shut", t, 2 + k),
  ),
  armsUp: upright("arms_up", (t, k) => alternate("arms_up", "arms_up_low", t, 0.9 + k * 0.8)),
  jump: upright("arms_up_low", (t, k) => {
    const beat = (t * (1.5 + k * 0.5)) % 1;
    const air = Math.max(0, Math.sin(beat * Math.PI * 1.5));
    return {
      ...between("arms_up_low", "arms_up", air, hold("arms_up_low")),
      lift: beat < 0.667 ? air * 0.16 : 0,
    };
  }),
  pump: upright("pump_low", (t, k) => alternate("pump_low", "pump_high", t, 1.1 + k * 0.7)),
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
  songClap: upright("stand_clap_open", (_t, k, news) => {
    const { beat, late } = songAt(news, k);
    // Hands meet on the second and third beats, as the organist asks.
    const inBar = (((beat - late * 0.16) % SONG.meter) + SONG.meter) % SONG.meter;
    const gap = Math.min(Math.abs(inBar - 1), Math.abs(inBar - 2));
    const shut = 1 - ease(gap / 0.45);
    return between("stand_clap_open", "stand_clap_shut", shut, singing(news, k, 0.7));
  }),
  songWave: upright("wave_in", (_t, k, news) => {
    const { bar, late } = songAt(news, k);
    const swing = 0.5 - 0.5 * Math.cos((bar - late * 0.15) * Math.PI);
    return between("wave_in", "wave_out", swing, singing(news, k, 0.9));
  }),
} satisfies Record<string, Clip>;

export type ClipName = keyof typeof CLIPS;

function talk(pose: string, t: number, k: number): Moment {
  const base = hold(pose, "none", false);
  const at = t % (5 + k * 3);
  if (at < 0.6) return between("sit", pose, ease(at / 0.6), base);
  // Nodding and gesturing: drift partway back and forth while turned to a friend.
  if (at < 4) {
    const voice = Math.max(0, Math.sin(at * (9 + k * 4))) * 0.35;
    return between(pose, "sit", 0.09 + 0.09 * Math.sin(at * (3 + k * 2)), { ...base, voice });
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

/** Mouths open on the notes and close between phrases; some people only mumble along. */
function singing(news: number, k: number, share: number): Moment {
  const base = hold("stand");
  if (news < 0 || news > SONG_SECONDS || (k * 13.7) % 1 > share) return base;
  const { beat, bar, late } = songAt(news, k);
  const note = Math.abs(Math.cos((beat - 0.25 - late * 0.12) * Math.PI));
  const breath = bar % 4 > 3.35 ? 0.1 : 1;
  return { ...base, voice: note * breath * (0.45 + 0.5 * ((k * 5.1) % 1)) };
}

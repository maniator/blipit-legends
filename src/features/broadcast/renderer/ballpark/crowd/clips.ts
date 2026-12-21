/** Moment-by-moment poses. Pure functions of time, so pausing, seeking and replays just work. */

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
  play(t: number, tempo: number): Moment;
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
  // Everyone sways with the song, so tempo is shared and only the depth of the lean differs.
  stretch: upright("stand", (t, k) =>
    t < 5
      ? alternate("stretch_left", "stretch_right", t, 0.24)
      : k < 0.6
        ? alternate("clap_high_open", "clap_high_shut", t, 1.55)
        : alternate("wave_in", "wave_out", t, 0.775),
  ),
} satisfies Record<string, Clip>;

export type ClipName = keyof typeof CLIPS;

function talk(pose: string, t: number, k: number): Moment {
  const base = hold(pose, "none", false);
  const at = t % (5 + k * 3);
  if (at < 0.6) return between("sit", pose, ease(at / 0.6), base);
  // Nodding and gesturing: drift partway back and forth while turned to a friend.
  if (at < 4) return between(pose, "sit", 0.09 + 0.09 * Math.sin(at * (3 + k * 2)), base);
  return between(pose, "sit", ease((at - 4) / 0.6), at > 4.4 ? hold("sit") : base);
}

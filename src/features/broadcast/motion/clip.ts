import type { Vec3 } from "@feat/broadcast/field/geometry";

import { type ArmGoal, packArm, unpackArm } from "./arms";
import { type FootGoal, type Frame, HANDLE_SPREAD, reachGoal } from "./frame";
import { recordedSway } from "./recorded/people";
import { REST_SKELETON, type Side } from "./skeleton";
import { solveTorso } from "./solver";
import { buildTrack, type Keys, sampleTrack, type Track } from "./tracks";
import type { Fingers, MotionInfo } from "./types";
import { clamp, DEG, lerp } from "./vec";

/** A wrist pinned to a point of the actor's frame at its key, such as a hand on a knee. */
export interface PinnedHand extends Omit<ArmGoal, "at"> {
  pin: Vec3;
}
/** Wrist pinned to a point; the elbow direction is measured outward for either arm. */
export const pin = (
  side: Side,
  point: Vec3,
  options: { elbow: Vec3; turn?: number; flex?: number },
): PinnedHand => ({
  pin: point,
  elbow: [options.elbow[0] * (side === "l" ? 1 : -1), options.elbow[1], options.elbow[2]],
  turn: options.turn ?? 0,
  flex: options.flex ?? 0,
});
export type ArmKey = readonly [t: number, goal: ArmGoal | PinnedHand];

export type WaveChannel = "pelvis" | "hips" | "chest" | "look" | "footL" | "footR" | "bat";
/** Small periodic movement on top of a pose; `cycles` is whole so loops always close. */
export interface Wave {
  on: WaveChannel;
  /** Component of the channel, in the units it is authored in. */
  at: number;
  size: number;
  cycles: number;
  phase?: number;
}

/** Authored movement. Angles are degrees; feet are `[t, x, y, z, yaw, heelLift, splay?, loose?]`. */
export interface Clip extends MotionInfo {
  pelvis: Keys;
  hips: Keys;
  chest: Keys;
  look: Keys;
  armL: readonly ArmKey[];
  armR: readonly ArmKey[];
  footL: Keys;
  footR: Keys;
  gripL?: Keys;
  gripR?: Keys;
  /** How straight index, middle, ring and little finger of the right hand are held out. */
  fingersR?: Keys;
  /** `[t, grip xyz, direction xyz, spread?]`, actor frame. */
  bat?: Keys;
  /** `[t, bottom, top]`: how far each hand follows the bat. */
  onBat?: Keys;
  /** The bat leaves the hands here. */
  batUntil?: number;
  waves?: readonly Wave[];
  /** Recorded balance and breath under the authored movement: which take, and how much of it. */
  sway?: { take: number; size: number };
}

type TrackName = WaveChannel | "armL" | "armR" | "gripL" | "gripR" | "fingersR" | "onBat";
const KEYED = [
  "pelvis",
  "hips",
  "chest",
  "look",
  "armL",
  "armR",
  "footL",
  "footR",
  "gripL",
  "gripR",
  "fingersR",
  "bat",
  "onBat",
] as const;
type Keyed = (typeof KEYED)[number];
export interface CompiledClip<C extends Clip = Clip> {
  /** Without its keys, which the tracks hold in far less memory. */
  clip: Omit<C, Keyed>;
  tracks: Partial<Record<TrackName, Track>>;
}

const pad = (keys: Keys, width: number, fill: number): Keys =>
  keys.map((k) => (k.length < width ? [...k, ...new Array(width - k.length).fill(fill)] : k));

const torsoAt = (tracks: CompiledClip["tracks"], t: number) => {
  const v = (name: "pelvis" | "hips" | "chest"): Vec3 =>
    sampleTrack(tracks[name] as Track, t) as unknown as Vec3;
  const rad = (a: Vec3): Vec3 => [a[0] * DEG, a[1] * DEG, a[2] * DEG];
  return solveTorso(
    { pelvis: v("pelvis"), pelvisRot: rad(v("hips")), chestRot: rad(v("chest")) },
    REST_SKELETON,
  );
};

export const compileClip = <C extends Clip>(clip: C): CompiledClip<C> => {
  const tracks: CompiledClip["tracks"] = {
    pelvis: buildTrack(clip.pelvis),
    hips: buildTrack(clip.hips),
    chest: buildTrack(clip.chest),
    look: buildTrack(clip.look),
    footL: buildTrack(pad(clip.footL, 8, 0)),
    footR: buildTrack(pad(clip.footR, 8, 0)),
  };
  if (clip.gripL) tracks.gripL = buildTrack(clip.gripL);
  if (clip.gripR) tracks.gripR = buildTrack(clip.gripR);
  if (clip.fingersR) tracks.fingersR = buildTrack(clip.fingersR);
  if (clip.bat) tracks.bat = buildTrack(pad(clip.bat, 8, HANDLE_SPREAD));
  if (clip.onBat) tracks.onBat = buildTrack(clip.onBat);
  const armTrack = (side: Side, keys: readonly ArmKey[]): Track =>
    buildTrack(
      keys.map(([t, goal]) => {
        const resolved =
          "pin" in goal
            ? reachGoal(torsoAt(tracks, t), side, goal.pin, { ...goal, at: [0, 0, 0] })
            : goal;
        return [t, ...packArm(resolved)];
      }),
    );
  tracks.armL = armTrack("l", clip.armL);
  tracks.armR = armTrack("r", clip.armR);
  const rest: Omit<C, Keyed> & Partial<Pick<C, Keyed>> = { ...clip };
  for (const name of KEYED) delete rest[name];
  return { clip: rest, tracks };
};

const foot = (v: readonly number[]): FootGoal => ({
  ball: [v[0], v[1], v[2]],
  yaw: v[3] * DEG,
  pitch: v[4] * DEG,
  splay: v[5],
  loose: clamp(v[6] ?? 0, 0, 1),
});

export const localTime = ({ duration, loop, runsOn = 0 }: MotionInfo, t: number): number =>
  loop ? ((t % duration) + duration) % duration : clamp(t, 0, duration + runsOn);

export const sampleClip = ({ clip, tracks }: CompiledClip, time: number): Frame => {
  const t = localTime(clip, time);
  const read = (name: TrackName): number[] => sampleTrack(tracks[name] as Track, t);
  const channels: Record<WaveChannel, number[] | null> = {
    pelvis: read("pelvis"),
    hips: read("hips"),
    chest: read("chest"),
    look: read("look"),
    footL: read("footL"),
    footR: read("footR"),
    bat: tracks.bat ? read("bat") : null,
  };
  for (const { on, at, size, cycles, phase = 0 } of clip.waves ?? []) {
    const channel = channels[on];
    if (channel) {
      channel[at] += size * Math.sin(2 * Math.PI * ((cycles * t) / clip.duration + phase));
    }
  }
  if (clip.sway) {
    const { take, size } = clip.sway;
    const { pelvis, hips, chest, look } = channels as Record<WaveChannel, number[]>;
    const sway = recordedSway(take, t, clip.duration);
    for (let k = 0; k < 3; k += 1) {
      pelvis[k] += sway[k] * size;
      hips[k] += sway[3 + k] * size;
      chest[k] += sway[6 + k] * size;
    }
    // The gaze is a point; a quarter of the recorded glances keeps it on what the motion is about.
    const reach = Math.hypot(look[0], look[2]);
    look[0] += reach * Math.sin(sway[9] * DEG * size * 0.25);
    look[1] -= reach * Math.sin(sway[10] * DEG * size * 0.25);
  }
  const vec = (v: number[] | null, k = 1): Vec3 => (v ? [v[0] * k, v[1] * k, v[2] * k] : [0, 0, 0]);
  const { bat } = channels;
  const hold = tracks.onBat ? read("onBat") : [1, 1];

  return {
    pelvis: vec(channels.pelvis),
    pelvisRot: vec(channels.hips, DEG),
    chestRot: vec(channels.chest, DEG),
    look: vec(channels.look),
    armL: unpackArm(read("armL")),
    armR: unpackArm(read("armR")),
    footL: foot(channels.footL as number[]),
    footR: foot(channels.footR as number[]),
    gripL: tracks.gripL ? read("gripL")[0] : 0.35,
    gripR: tracks.gripR ? read("gripR")[0] : 0.35,
    ...(tracks.fingersR && { fingersR: read("fingersR") as unknown as Fingers }),
    bat: bat
      ? {
          grip: vec(bat),
          dir: [bat[3], bat[4], bat[5]],
          spread: bat[6],
          bottom: hold[0],
          top: hold[1],
          dropped: t >= (clip.batUntil ?? Infinity),
        }
      : null,
  };
};

/** Personal variation: `style` 0…1 mapped onto a range. */
export const styled = (style: number, lo: number, hi: number): number => lerp(lo, hi, style);

import { type HabitKind, habitTakes, seatedHabit, standingHabit } from "../recorded/habits";
import type { TakeKeys } from "../recorded/people";
import type { AuthoredClip, ClipBuilder } from "./shared";

/**
 * What ballplayers do between pitches, as real people were recorded doing it. Every one leaves
 * from the standing or the sitting pose and comes back to it. Style picks the recording.
 */
const pick = (kind: HabitKind, style: number): number =>
  Math.min(habitTakes(kind).length - 1, Math.floor(style * habitTakes(kind).length));

const played = (take: TakeKeys, loop = false): AuthoredClip => ({
  ...take,
  loop,
  markers: {},
  gripL: [[0, 0.45]],
  gripR: [[0, 0.3]],
});
const standing =
  (kind: HabitKind): ClipBuilder =>
  ({ style }) =>
    played(standingHabit(kind, pick(kind, style)));
const seated =
  (kind: HabitKind, loop = false): ClipBuilder =>
  ({ style }) =>
    played(seatedHabit(kind, pick(kind, style)), loop);

/** The bare hand to the mouth, nose or chin. */
export const habitFace = standing("face");
/** The bare hand up to the cap, working it about. */
export const habitCap = standing("cap");
export const habitThink = standing("think");
export const habitLaugh = standing("laugh");
export const talkLeft = standing("talk_left");
export const talkRight = standing("talk_right");
export const listenLeft = standing("listen_left");
export const listenRight = standing("listen_right");

/** When the chest heaves in each recording: that is when it leaves the mouth. */
const SPAT_AT = [1.75, 1.15];
export const habitSpit: ClipBuilder = ({ style }) => {
  const nth = pick("spit", style);
  return { ...played(standingHabit("spit", nth)), markers: { release: SPAT_AT[nth] } };
};

export const sitBench = seated("sit", true);
export const sitHabit = seated("sit_habit");
export const sitLaugh = seated("sit_laugh");
export const sitTalkLeft = seated("sit_talk_left");
export const sitTalkRight = seated("sit_talk_right");
export const sitListenLeft = seated("sit_listen_left");
export const sitListenRight = seated("sit_listen_right");

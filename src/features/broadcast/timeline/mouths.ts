import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import type { MouthAct, MouthHabit } from "@blipit/scene3d/renderer/types";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor, personOf } from "@blipit/scene3d/timeline/cosmetic";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorSegment, ActorTrack, ShotKind } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";

import { weariness } from "./weariness";

/**
 * What players do with their mouths: gum and its bubbles, sunflower seeds and their shells,
 * spitting, talking. Everything follows from who they are and which play it is, so a replay
 * shows the same bubble and no two players chew in step.
 */

/** Everyone keeps to their own for the whole game. */
export const chewOf = (id: string): MouthHabit["chewing"] => {
  const taste = cosmeticFor(`chews:${id}`).next();
  if (taste < 0.36) return "gum";
  return taste < 0.62 ? "seeds" : null;
};

/** Seeds are for the field and the dugout: nobody works on them while pitching or hitting. */
const NO_SEEDS = /^(P|batter|on_deck|runner_.*|relief)$/;
const chewsNow = (track: ActorTrack): MouthHabit["chewing"] => {
  const chews = track.team === null ? null : chewOf(personOf(track));
  return NO_SEEDS.test(track.role) && chews === "seeds" ? null : chews;
};

interface Planned {
  kind: "bubble" | "shell";
  t0: number;
  t1: number;
  seconds: number;
}

const CLOSE: ReadonlySet<ShotKind> = new Set<ShotKind>([
  "face_close",
  "player_close",
  "pitcher_close",
  "batter_close",
  "pitcher_profile",
]);
/** Seconds between chances to do something, and how often it is taken. */
const EVERY = { gum: 13, seeds: 6.5 } as const;
const TAKEN = { gum: 0.4, seeds: 0.6 } as const;
/** How often the camera catches it, once it has settled on a face. */
const CAUGHT = 0.6;
/** Before a shell leaves the lips, and after. */
const SHELL = { before: 0.35, after: 1.1 };

/** The hand is at the mouth, or the head goes with something else. */
const BUSY: ReadonlySet<MotionName> = new Set<MotionName>([
  "habit_face",
  "idle_cap",
  "habit_think",
  "habit_spit",
  "sit_habit",
  "sit_laugh",
  "sit_talk_left",
  "sit_talk_right",
  "rail_talk_left",
  "rail_talk_right",
  "mound_talk",
  "pitch_spent",
  "pitch_set",
  "pitch_windup",
  "pitch_stretch",
  "slide_feet",
  "slide_popup",
  "slide_hook",
  "slide_head",
  "field_dive",
  "field_layout",
  "runner_break",
  "runner_tag",
  "runner_tag_break",
  "bat_drop_run",
  "high_five",
  "bat_stance",
  "bat_swing",
  "celebrate",
  "dejected",
]);
const STROLLING = 2.5;
/** A pitcher this worn out needs his breath for himself. */
const WINDED = 0.2;

const segmentAt = ({ segments }: ActorTrack, t: number): ActorSegment | undefined => {
  let found: ActorSegment | undefined;
  for (const segment of segments) if (segment.t0 <= t) found = segment;
  return found;
};

const free = (script: PlayScript, track: ActorTrack, t0: number, t1: number): boolean => {
  if (t0 < 0 || t1 > script.duration) return false;
  if (script.ball.some((b) => (b.kind === "flight" || b.kind === "roll") && b.t0 < t1 && b.t1 > t0))
    return false;
  if (track.segments.some((s) => s.t0 < t1 && s.t1 > t0 && BUSY.has(s.motion))) return false;
  for (let t = t0; t < t1 + 0.2; t += 0.2)
    if (sampleRoot(track, Math.min(t, t1)).speed >= STROLLING) return false;
  return true;
};

const act = (chews: "gum" | "seeds", t: number, vary: Cosmetic): Planned => {
  if (chews === "seeds")
    return { kind: "shell", t0: t, t1: t + SHELL.before + SHELL.after, seconds: SHELL.after };
  const seconds = vary.range(1.7, 3.1);
  // The gum goes back in and is chewed again for a moment.
  return { kind: "bubble", t0: t, t1: t + seconds + 0.6, seconds };
};

const plan = (script: PlayScript, track: ActorTrack): readonly Planned[] => {
  const id = personOf(track);
  const chews = chewsNow(track);
  if (!chews || track.equipment.head === "mask") return [];
  if (track.role === "P" && weariness(script.event.before) > WINDED) return [];
  const vary = cosmeticFor(`mouth:${script.event.seq}:${id}`);
  const wanted: Planned[] = [];
  for (const { t, kind, subject } of script.shots)
    if (subject === track.role && CLOSE.has(kind) && vary.chance(CAUGHT))
      wanted.push(act(chews, t + vary.range(0.5, 1.3), vary));
  const every = EVERY[chews];
  for (let from = vary.range(-0.5, 0.5) * every; from < script.duration; from += every)
    if (vary.chance(TAKEN[chews])) wanted.push(act(chews, from + vary.next() * every * 0.6, vary));
  // The ones for the camera come first in the list, so they win over whatever overlaps them.
  return wanted.reduce<Planned[]>((kept, one) => {
    const clash = kept.some(({ t0, t1 }) => one.t0 < t1 + 2 && one.t1 > t0 - 2);
    return clash || !free(script, track, one.t0, one.t1) ? kept : [...kept, one];
  }, []);
};

const plans = new WeakMap<ActorTrack, readonly Planned[]>();
const plannedFor = (script: PlayScript, track: ActorTrack): readonly Planned[] => {
  let acts = plans.get(track);
  if (!acts) plans.set(track, (acts = plan(script, track)));
  return acts;
};

/** Seconds at either end of a recording in which people are still settling. */
const SETTLING = 0.6;

const actOf = (script: PlayScript, track: ActorTrack, time: number): MouthAct | null => {
  const segment = segmentAt(track, time);
  if (segment) {
    const { motion, t0, t1, offset, params } = segment;
    const at = offset + time - t0;
    if (motion === "habit_spit") {
      const { markers, duration } = getMotionInfo(motion, params);
      const leaves = markers.release ?? 0;
      return { kind: "spit", at: at - leaves, seconds: duration - leaves };
    }
    const settled = time > t0 + SETTLING && time < t1 - SETTLING;
    if (settled && /^(sit|rail)_talk/.test(motion)) return { kind: "talk", at, seconds: t1 - t0 };
    if (settled && /laugh/.test(motion)) return { kind: "laugh", at, seconds: t1 - t0 };
  }
  const now = plannedFor(script, track).find(({ t0, t1 }) => time >= t0 && time < t1);
  if (!now) return null;
  const { kind, t0, seconds } = now;
  return { kind, at: time - t0 - (kind === "shell" ? SHELL.before : 0), seconds };
};

export const mouthFor = (script: PlayScript, track: ActorTrack, time: number): MouthHabit => ({
  chewing: chewsNow(track),
  act: actOf(script, track, time),
});

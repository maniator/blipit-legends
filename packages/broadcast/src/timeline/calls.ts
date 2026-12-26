import type { DefensivePosition, GroundPoint } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, distance, SECOND, yawToward } from "@blipit/scene3d/field/geometry";
import type { MotionName } from "@blipit/scene3d/motion/types";
import type { ActorRole, ShotKind, UmpireCall } from "@blipit/scene3d/timeline/types";

import type { Bag } from "./fielding";
import { bagSpot } from "./fielding";
import type { ScriptDraft } from "./scriptDraft";

/** Umpires: who has the call, where they see it from, and the signal that goes with the voice. */

export type Umpire = Extract<ActorRole, `ump_${string}`>;

const AT_BAG: Record<Bag, Umpire> = {
  0: "ump_first",
  1: "ump_second",
  2: "ump_third",
  3: "ump_plate",
};

/**
 * From the bag to where its umpire watches a play there: about five metres off, square to the
 * throw, out of the runner's way and facing the main cameras. At the plate it is a step off the
 * first base line extended, across from the runner and the tag.
 */
const ANGLE: Record<Bag, GroundPoint> = {
  0: [1.2, -4.8],
  1: [1.6, -4.7],
  2: [-1.2, -4.8],
  3: [1.5, 1.3],
};

const SIGNAL: Partial<Record<UmpireCall, MotionName>> = {
  strike: "umpire_strike",
  strikeout: "umpire_strikeout",
  foul: "umpire_foul",
  out: "umpire_out",
  safe: "umpire_safe",
};

/** Seconds the picture stays with a call, so that the signal can be read. */
const ON_AIR = 1.2;
/** Seconds a camera cutting to the bag has to be there before the call, and before the runner. */
const CUT = { call: 1.3, runner: 1 };
/** Seconds a picture has to have been on for a cut away from it not to look like a mistake. */
const SETTLED = 1.6;
/**
 * A throw that lands this long before the call is followed all the way instead. The lens closes in
 * that much later too, once the camera has caught up with the ball.
 */
const LANDED = 0.4;
/** Metres a second an umpire hustles at most, and moves when there is time. */
const PACE = { most: 5, easy: 3.2 };

/** Voice and signal together. Umpires are only heard when the picture shows them. */
export const callIt = (
  draft: ScriptDraft,
  umpire: Umpire,
  { t, call, silent = false }: { t: number; call: UmpireCall; silent?: boolean },
): void => {
  if (!silent) draft.cue({ t, kind: "umpire", call });
  const motion = SIGNAL[call];
  if (motion) draft.get(umpire).sync({ motion, marker: "call", at: t });
};

/**
 * A play at a bag: its umpire moves in while the ball is on its way, sets, and calls it. The
 * camera stays for the last call of a play only, so an earlier one is signalled in silence.
 */
export const callAtBag = (
  draft: ScriptDraft,
  bag: Bag,
  {
    t,
    call,
    from,
    beaten = t,
    more = false,
  }: { t: number; call: "out" | "safe"; from: number; beaten?: number; more?: boolean },
): void => {
  const umpire = AT_BAG[bag];
  const actor = draft.get(umpire);
  const [x, z] = bagSpot(bag);
  const spot: GroundPoint = [x + ANGLE[bag][0], z + ANGLE[bag][1]];
  // Someone who has just signalled a catch or a fair ball finishes that first.
  const free = Math.max(from, actor.idleFrom);
  const start = actor.where(free).at;
  const metres = distance(start, spot);
  const seconds = Math.min(metres / PACE.easy + 0.4, t - 0.9 - free);
  // With too little time they set wherever they have got to.
  const share = Math.min(1, (Math.max(0, seconds) * PACE.most) / Math.max(0.1, metres));
  const set: GroundPoint = [
    start[0] + (spot[0] - start[0]) * share,
    start[1] + (spot[1] - start[1]) * share,
  ];
  const yaw = yawToward(set, [x, z]);
  if (seconds > 0.5)
    actor.go({ t0: free, t1: free + seconds, via: [set], yaw, then: "umpire_ready" });
  else actor.face(free, yaw);
  callIt(draft, umpire, { t, call, silent: more });
  if (!more) draft.call = { by: umpire, bag, beaten, t, until: t + ON_AIR };
};

const CATCHES: Record<DefensivePosition, Umpire> = {
  P: "ump_plate",
  C: "ump_plate",
  "1B": "ump_first",
  "2B": "ump_second",
  SS: "ump_second",
  "3B": "ump_third",
  LF: "ump_third",
  CF: "ump_second",
  RF: "ump_first",
};

/**
 * A ball caught in the air: the nearest umpire turns to it and raises a fist. The picture stays
 * with the catch, so nothing is heard.
 */
export const callCatch = (
  draft: ScriptDraft,
  fielder: DefensivePosition,
  { t, from, at }: { t: number; from: number; at: GroundPoint },
): void => {
  const umpire = CATCHES[fielder];
  draft.get(umpire).face(from, at);
  callIt(draft, umpire, { t, call: "out", silent: true });
};

/** Radians from the middle of the field beyond which a ball is close enough to a line to call. */
const NEAR_LINE = 0.66;

/**
 * A ball down the line that stays in: once it is down, the umpire there points into the field,
 * without a word.
 */
export const callFair = (
  draft: ScriptDraft,
  { angle, contactAt, landsAt }: { angle: number; contactAt: number; landsAt: number },
): void => {
  if (Math.abs(angle) < NEAR_LINE) return;
  const actor = draft.get(angle > 0 ? "ump_first" : "ump_third");
  const turned = actor.face(contactAt + 0.3, SECOND);
  const at = Math.max(contactAt + 1.1, landsAt + 0.3, turned + 0.4);
  actor.sync({ motion: "umpire_fair", marker: "call", at });
};

/** The camera up behind the plate: from there every umpire stands just behind their bag. */
const INFIELD: ShotKind = "infield_action";
/** Metres to either side of a bag that an upright picture of it shows well. */
const BESIDE_BAG = 4.4;
/** Pictures that come, or may come, from the camera high behind the plate. */
const FROM_HOME: readonly ShotKind[] = [INFIELD, "outfield_track", "runner"];
/** Metres from a bag within which whoever has the ball is in the same picture as the runner. */
const NEAR_BAG = 5;
/** Metres from a bag within which a fielder counts as covering it. */
const COVERS = 1.5;

/**
 * Bag, runner and umpire in one picture, and nothing cuts away from the signal. It is aimed at
 * whoever covers the bag, because the umpire stands just behind them. At first the camera that
 * followed the throw stays on and closes in once the ball is there; anywhere else it is a cut,
 * early enough to see the slide. Out or safe makes no difference to any of it.
 */
export const showCall = (draft: ScriptDraft): void => {
  if (!draft.call) return;
  const { by, bag, beaten, t, until } = draft.call;
  const base = bagSpot(bag);
  const [cover] = DEFENSIVE_POSITIONS.map((role) => ({
    role,
    metres: distance(draft.get(role).where(t).at, base),
  })).sort((a, b) => a.metres - b.metres);
  const subject = cover.metres < COVERS ? cover.role : by;
  const showing = (at: number) =>
    draft.shots.filter((shot) => shot.t < at).sort((a, b) => b.t - a.t)[0];
  const leg = draft.ball.find(({ t0, t1 }) => t >= t0 && t < t1);
  const landed = leg?.kind === "held" && leg.by === cover.role ? leg.t0 : Infinity;
  const now = showing(landed);
  const follows = now !== undefined && now.subject !== null && now.kind === INFIELD;
  // Anywhere but at first there is a runner sliding in, whom the camera on the ball would miss
  // while an infielder still has it somewhere else.
  const slides = beaten - CUT.runner;
  const holding = draft.ball.find(({ t0, t1 }) => slides >= t0 && slides < t1);
  const near =
    holding?.kind === "held" && distance(draft.get(holding.by).where(slides).at, base) < NEAR_BAG;
  const stays = (bag === 0 || near) && landed <= t - LANDED && follows;
  let on = stays ? landed + LANDED : Math.min(t - CUT.call, slides);
  const last = showing(on);
  if (!stays && last && last.t > on - SETTLED) {
    // Two cuts in a row are one too many. One that was about to show the runner becomes this one.
    if (last.kind === "runner") on = last.t;
    else if (showing(last.t)) draft.shots.splice(draft.shots.indexOf(last), 1);
  }
  const kept = draft.shots.filter((shot) => shot.t < on || shot.t >= until);
  draft.shots.splice(0, draft.shots.length, ...kept);
  // A cut goes to another camera: the one that is on already would seem to jump.
  const before = showing(on)?.kind;
  const same = !stays && before !== undefined && FROM_HOME.includes(before);
  if (!same) return draft.shot({ t: on, kind: INFIELD, subject, size: "full" });
  const { at } = draft.get(by).where(t);
  // Only as far toward the umpire as a phone needs: the runner may come from the other side.
  const metres = distance(at, base);
  const share = Math.max(0, metres - BESIDE_BAG) / metres;
  const between = (axis: 0 | 1) => base[axis] + (at[axis] - base[axis]) * share;
  draft.shot({
    t: on,
    kind: "infield_high",
    subject,
    focus: [between(0), between(1)],
    size: "full",
  });
};

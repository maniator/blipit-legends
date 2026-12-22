import type { DefensivePosition, GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, SECOND, yawToward } from "@feat/broadcast/field/geometry";
import type { MotionName } from "@feat/broadcast/motion/types";

import type { Bag } from "./fielding";
import { bagSpot } from "./fielding";
import type { ScriptDraft } from "./scriptDraft";
import type { ActorRole, ShotKind, UmpireCall } from "./types";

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
 * throw, out of the runner's way and facing the main cameras.
 */
const ANGLE: Record<Bag, GroundPoint> = {
  0: [1.3, -4.8],
  1: [1.6, -4.7],
  2: [-1.3, -4.8],
  3: [-2.6, 1.9],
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
/** Seconds before a call that the picture goes to whoever makes it: a swing takes a while. */
const TURN = { swing: 0.9, cut: 1.3 };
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
    more = false,
  }: { t: number; call: "out" | "safe"; from: number; more?: boolean },
): void => {
  const umpire = AT_BAG[bag];
  const actor = draft.get(umpire);
  const [x, z] = bagSpot(bag);
  const spot: GroundPoint = [x + ANGLE[bag][0], z + ANGLE[bag][1]];
  const start = actor.where(from).at;
  const metres = distance(start, spot);
  const seconds = Math.min(metres / PACE.easy + 0.4, t - 0.9 - from);
  // With too little time they set wherever they have got to.
  const share = Math.min(1, (Math.max(0, seconds) * PACE.most) / Math.max(0.1, metres));
  const set: GroundPoint = [
    start[0] + (spot[0] - start[0]) * share,
    start[1] + (spot[1] - start[1]) * share,
  ];
  const yaw = yawToward(set, [x, z]);
  if (seconds > 0.5)
    actor.go({ t0: from, t1: from + seconds, via: [set], yaw, then: "umpire_ready" });
  else actor.face(from, yaw);
  callIt(draft, umpire, { t, call, silent: more });
  if (!more) draft.call = { by: umpire, t, until: t + ON_AIR };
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
const NEAR_LINE = 0.6;

/** A ball down the line that stays in: the umpire there points into the field, without a word. */
export const callFair = (draft: ScriptDraft, angle: number, contactAt: number): void => {
  if (Math.abs(angle) < NEAR_LINE) return;
  const actor = draft.get(angle > 0 ? "ump_first" : "ump_third");
  const turned = actor.face(contactAt + 0.3, SECOND);
  actor.sync({
    motion: "umpire_fair",
    marker: "call",
    at: Math.max(contactAt + 1.1, turned + 0.4),
  });
};

/** Cameras on the infield that the picture can be handed to, or simply stay with. */
const INFIELD: readonly ShotKind[] = ["infield_action", "infield_high"];
/** Metres from ball to umpire within which one camera can swing over without whipping round. */
const NEAR = 9;

/** Where whoever has the ball is, if somebody has. */
const holderAt = (draft: ScriptDraft, t: number): GroundPoint | null => {
  const leg = draft.ball.find(({ t0, t1 }) => t >= t0 && t < t1);
  return leg?.kind === "held" ? draft.get(leg.by).where(t).at : null;
};

/**
 * The picture is on whoever calls the play, and nothing cuts away from the signal. If the ball is
 * at the bag in good time, the camera that followed it there swings over. Otherwise it is a cut,
 * made early enough to see the runner and the throw get there.
 */
export const showCall = (draft: ScriptDraft): void => {
  if (!draft.call) return;
  const { by, t, until } = draft.call;
  const showing = (at: number) =>
    draft.shots.filter((shot) => shot.t < at).sort((a, b) => b.t - a.t)[0]?.kind;
  const swing = t - TURN.swing;
  const now = showing(swing);
  const ball = holderAt(draft, swing);
  const beside = ball !== null && distance(ball, draft.get(by).where(swing).at) < NEAR;
  const stays = beside && INFIELD.includes(now);
  const on = stays ? swing : t - TURN.cut;
  const kind = stays ? now : INFIELD.find((other) => other !== showing(on))!;
  const kept = draft.shots.filter((shot) => shot.t < on || shot.t >= until);
  draft.shots.splice(0, draft.shots.length, ...kept);
  draft.shot({ t: on, kind, subject: by });
};

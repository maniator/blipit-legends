import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { bullpenSpot, distance, dugoutSpot, yawToward } from "@feat/broadcast/field/geometry";
import { getMotionInfo } from "@feat/broadcast/motion";
import type { PlayEvent, ShiftEvent, SubstitutionEvent } from "@feat/gameplay/context/playEvents";

import { headIn } from "./baserunning";
import { battingSide } from "./cast";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage } from "./stage";
import { castFor, fieldSpot } from "./stage";
import type { Pacing } from "./types";

type Shown = Exclude<Pacing, "instant">;
const LENGTH: Record<Shown, { change: number; pinch: number; shift: number }> = {
  realistic: { change: 24, pinch: 11.4, shift: 4 },
  brisk: { change: 9, pinch: 5, shift: 2.5 },
  fast: { change: 3, pinch: 2, shift: 1.2 },
};

/** Puts people where the last script left them, or at their posts if there was none. */
export const holdStage = (draft: ScriptDraft, event: PlayEvent, stage: Stage | null): void => {
  for (const member of castFor(event.before)) {
    const was = stage?.players.find(
      (p) => p.team === member.team && p.playerId !== null && p.playerId === member.playerId,
    );
    const away = stage && !was;
    draft.add({
      ...member,
      at: was?.at ?? (away ? dugoutSpot(member.team!) : member.at),
      yaw: was?.yaw ?? member.yaw,
      idle: "stand",
    });
  }
};

/** A reliever jogs in from the bullpen as the old pitcher walks off. */
export const changePitcher = (
  draft: ScriptDraft,
  event: SubstitutionEvent,
  pacing: Shown,
): number => {
  const seconds = LENGTH[pacing].change;
  // Sides may not have changed over yet: only show the walk if the team is in the field.
  const old = draft.actors.get("P");
  const pen = bullpenSpot(event.team);
  const mound: GroundPoint = [0.9, -17.6];
  const run = distance(pen, mound);
  const k = Math.min(1, (seconds * 0.7 * 5.2) / run);
  const at: GroundPoint = [mound[0] + (pen[0] - mound[0]) * k, mound[1] + (pen[1] - mound[1]) * k];
  if (old && old.track.playerId === event.outId)
    headIn(draft, "P", { t: seconds * 0.15, team: event.team });
  const reliever = draft.add({
    role: "relief",
    team: event.team,
    playerId: event.inId,
    at,
    yaw: yawToward(at, mound),
    side: "R",
    equipment: { glove: "field", head: "cap" },
    idle: "jog",
  });
  reliever.go({ t0: 0.2, t1: seconds * 0.85, via: [mound], yaw: 0 });
  draft.cue({ t: 0.3, kind: "organ", piece: "pitching_change", maxDuration: seconds - 1 });
  draft.shot({ t: 0, kind: "mound_visit", subject: "P" });
  draft.shot({ t: seconds * 0.35, kind: "runner", subject: "relief" });
  draft.revealAt = Math.min(1.5, seconds * 0.2);
  return seconds;
};

/** Metres a second with a bat in hand and nobody hurrying. */
const STROLL = 1.7;

/** The hitter due up goes back and someone else walks out with a bat. */
export const pinchHit = (draft: ScriptDraft, event: SubstitutionEvent, pacing: Shown): number => {
  const seconds = LENGTH[pacing].pinch;
  const leaving = [...draft.actors.values()].find((a) => a.track.playerId === event.outId);
  if (leaving) headIn(draft, leaving.track.role, { t: 0.3, team: event.team });
  const from = dugoutSpot(event.team);
  const deck: GroundPoint = [from[0] * 0.45, 3];
  // Only as much of the way as a stroll with the bat covers, and time for a swing after it.
  const swing = getMotionInfo("bat_loosen").duration + 0.1;
  const swings = seconds > swing + 3;
  const walk = swings ? seconds - swing : seconds * 0.8;
  const reach = Math.min(1, ((walk - 0.6) * STROLL) / distance(from, deck));
  const start: GroundPoint = [
    deck[0] + (from[0] - deck[0]) * reach,
    deck[1] + (from[1] - deck[1]) * reach,
  ];
  const hitter = draft.add({
    role: "relief",
    team: event.team,
    playerId: event.inId,
    at: start,
    yaw: yawToward(start, deck),
    side: battingSide(event.after, event.inId),
    throws: "R",
    equipment: { glove: "none", head: "helmet", batUntil: Infinity },
    idle: "bat_walk",
  });
  hitter.go({ t0: 0, t1: walk, via: [deck], gait: "bat_walk", then: "bat_rest" });
  if (swings) hitter.play("bat_loosen", walk, "bat_rest");
  draft.shot({ t: 0, kind: "dugout", subject: "relief" });
  draft.shot({ t: seconds * 0.4, kind: "batter_close", subject: "relief" });
  draft.revealAt = Math.min(1.2, seconds * 0.2);
  return seconds;
};

/** Infielders trade spots; the camera pulls back to show it. */
export const shiftDefense = (draft: ScriptDraft, event: ShiftEvent, pacing: Shown): number => {
  const seconds = LENGTH[pacing].shift;
  for (const position of ["1B", "2B", "3B", "SS", "LF", "CF", "RF"] as const) {
    const to = fieldSpot(position, event.after);
    const actor = draft.get(position);
    const metres = distance(actor.where(0).at, to);
    if (metres < 0.5 || metres > 25) continue;
    actor.go({
      t0: 0.2,
      t1: Math.min(seconds, 0.8 + metres / 3),
      via: [to],
      yaw: yawToward(to, [0, 0]),
    });
  }
  draft.shot({ t: 0, kind: "overview", subject: null });
  draft.revealAt = 0.4;
  return seconds;
};

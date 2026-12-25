import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, distance, yawToward } from "@blipit/scene3d/field/geometry";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "../actorDraft";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import { doneWithBall, sulk } from "./losers";
import { jump, takePlaces } from "./mob";
import type { Prize } from "./party";
import { GUESTS, pileFor, showOn } from "./party";
import { breakUp, FLOOD, recut, roar } from "./pile";
import { callOut, quirks, runOut, sideOf } from "./teammates";

/** In front of the rubber, where the ground is all but level. */
const MOUND: GroundPoint = [0, -15.6];
/** Half the way between two people who jump into each other's arms, metres. */
const HUG = 0.36;
/** Metres a second: the catcher with all his gear on, and the others. */
const CATCHER = 5;
const FIELDER = 5.6;

/**
 * A series is won in the field: the catcher runs out to his pitcher, and the whole team jumps on
 * the two of them. Returns when most of them are there.
 */
export const mobTheMound = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  { stage, prize, seconds }: { stage: Stage | null; prize: Prize; seconds: number },
): number => {
  const team = (1 - event.battingTeam) as 0 | 1;
  const side = sideOf(team);
  const vary = quirks(event, "series");
  const from = draft.revealAt + 0.3;
  const [pitcher, catcher] = [draft.get("P"), draft.get("C")];

  // Arms up where he stands, then toward the man who is coming out to him.
  const up = Math.max(from, Math.min(pitcher.arrival, from + 1.5));
  pitcher.play("celebrate", up);
  const his: GroundPoint = [MOUND[0], MOUND[1] - HUG];
  const its: GroundPoint = [MOUND[0], MOUND[1] + HUG];
  const sets = Math.max(from + 0.4, Math.min(catcher.arrival, from + 1.5));
  const reaches = sets + distance(catcher.where(sets).at, its) / CATCHER + 0.6;
  catcher.go({ t0: sets, t1: reaches, via: [its], yaw: yawToward(its, his) });
  const leaves = Math.max(up + 1.3, doneWithBall(draft, "P"));
  const meets = leaves + Math.max(0.8, distance(pitcher.where(leaves).at, his) / 3.4 + 0.5);
  pitcher.go({ t0: leaves, t1: meets, via: [his], yaw: yawToward(his, its) });
  const together = Math.max(reaches, meets);

  const mates = callOut(draft, event, { team, stage, count: GUESTS[prize] });
  const fielders = DEFENSIVE_POSITIONS.filter((p) => p !== "P" && p !== "C").map((p) =>
    draft.get(p),
  );
  const leaving = new Map<ActorDraft, number>();
  fielders.forEach((actor) =>
    leaving.set(
      actor,
      Math.max(
        from + vary.range(0.1, 0.8),
        Math.min(actor.arrival, from + 1.5),
        doneWithBall(draft, actor.track.role),
      ),
    ),
  );
  mates.forEach((mate, i) => leaving.set(mate, from + i * 0.2 + vary.range(0, 0.4)));
  const people = [...fielders, ...mates];
  const places = takePlaces(
    people.map((actor) => ({ actor, t: leaving.get(actor)! })),
    MOUND,
  );
  const arrivals = people.map((actor) => {
    const [t, to] = [leaving.get(actor)!, places.get(actor)!];
    const yaw = yawToward(to, MOUND);
    if (mates.includes(actor)) return runOut(actor, { t, to, yaw, pace: FLOOD });
    // Nobody lands on the two in the middle before they have found each other.
    const t1 = Math.max(together + 0.2, t + distance(actor.where(t).at, to) / FIELDER + 0.6);
    actor.go({ t0: t, t1, via: [to], from: actor.speedAt(t - 0.02), yaw });
    return t1;
  });
  const inOrder = [...arrivals].sort((a, b) => a - b);
  const joined = Math.max(together, inOrder[Math.floor(inOrder.length / 3)] ?? together);
  const until = joined + pileFor(prize);
  jump(pitcher, meets + 0.1, until);
  jump(catcher, reaches + 0.1, until);
  people.forEach((actor, i) => jump(actor, Math.min(until - 0.5, arrivals[i] + 0.1), until));
  sulk(draft, { team: event.battingTeam, from: draft.revealAt + 0.5, vary, party: MOUND });
  breakUp([...people, pitcher, catcher], until);
  roar(draft, together, team);

  // The bench on its way out, and back in time for the two in the middle.
  const hug = Math.max(from + 4.2, together - 1.2);
  recut(draft, from + 0.8, [
    { t: from + 0.8, kind: "player_close", subject: "P" },
    { t: from + 2.4, kind: "gathering", subject: null, focus: [side * 14, 1] },
    { t: hug, kind: "gathering", subject: "P", focus: MOUND },
    { t: hug + 4.4, kind: "crowd", subject: null },
    { t: hug + 7, kind: "gathering", subject: null, focus: MOUND },
  ]);
  showOn(draft, {
    prize,
    from: hug + 11.4,
    until: joined + seconds,
    middle: MOUND,
    hero: "P",
    team,
  });
  return joined;
};

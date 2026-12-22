import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { yawToward } from "@feat/broadcast/field/geometry";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import type { ScriptDraft } from "../scriptDraft";
import type { Shot } from "../types";
import { makeRoom } from "../watching";
import { crossPlate, walkOn } from "./crossPlate";
import type { Trot } from "./homeRun";
import { sulk } from "./losers";
import { mob } from "./mob";
import { breakUp, clearPlate, CUT, FLOOD, PILE, recut, roar, TEAM_SIZE, waitingSpot } from "./pile";
import { callOut, quirks, runOut, sideOf } from "./teammates";

/** Seconds before the plate that a hitter who has won it throws an arm up. */
const RAISED = 0.9;
/** A home run that ends the game: the whole team is waiting when he gets to the plate. */
export const pileAtPlate = (
  draft: ScriptDraft,
  event: PitchEvent,
  { runners, home, stage, pacing }: Trot,
): number => {
  const team = event.battingTeam;
  const side = sideOf(team);
  const vary = quirks(event, "walk-off");
  const hero = draft.get("batter");
  // Just past the plate, so that he treads on it and runs on into their arms.
  const middle: GroundPoint = [0.7, 0.8];
  const deck = draft.actors.get("on_deck");
  // Whoever was up next throws his bat aside while everybody watches the ball.
  if (deck) deck.track.equipment.batUntil = draft.revealAt + CUT;
  const mates = callOut(draft, event, { team, stage, count: TEAM_SIZE });
  const first = [...(deck ? [{ actor: deck, home: draft.revealAt + 1 }] : []), ...runners];
  const count = first.length + mates.length;

  first.forEach(({ actor, home: scored }, n) => {
    const at = waitingSpot(n, count, middle);
    const past = actor === deck ? scored : crossPlate(actor, scored, { side }).past;
    actor.loop("celebrate", walkOn(actor, past, { at, yaw: yawToward(at, [-6, -6]) }) + 0.3);
  });
  mates.forEach((mate, i) => {
    const to = waitingSpot(first.length + i, count, middle);
    const t = draft.revealAt + 0.7 + i * 0.28 + vary.range(0, 0.4);
    const arrives = runOut(mate, { t, to, yaw: yawToward(to, [-6, -6]), pace: FLOOD });
    mate.loop(vary.chance(0.3) ? "hop" : "celebrate", arrives + 0.3);
  });
  clearPlate(draft, [-side * 7, 6]);
  makeRoom(draft, { since: draft.revealAt, until: home });
  sulk(draft, {
    team: (1 - team) as 0 | 1,
    from: draft.revealAt + 1,
    vary,
    party: middle,
    clear: true,
    trotting: [hero, ...runners.map(({ actor }) => actor)],
  });

  const { touch } = crossPlate(hero, home, { side, to: [middle], pace: 4.2 });
  // An arm goes up as he comes down the line.
  hero.reach("throwing", touch - RAISED, null, 0.8, "high_five");
  draft.plateAt = touch;
  const until = touch + PILE;
  const people = [...first.map(({ actor }) => actor), ...mates];
  mob([hero], people, { middle, from: touch, until });
  breakUp([...people, hero], until);
  // Nobody sits down before he is home. A fast broadcast is over long before that.
  if (pacing !== "fast") {
    roar(draft, touch - 6, team);
    roar(draft, touch + 0.2, team);
  }

  return touch;
};

/**
 * The pictures of it. Asked for once everything else about the play is planned. Without the trot,
 * only the team on its way to the plate.
 */
export const showPile = (draft: ScriptDraft, side: 1 | -1, trotting: boolean): void => {
  const home = draft.plateAt;
  const from = draft.revealAt;
  const focus: GroundPoint = [side * 0.5, -0.5];
  const out: Shot = { t: from + CUT, kind: "gathering", subject: null, focus: [side * 13, 2] };
  if (!trotting) {
    recut(draft, out.t, [out, { t: from + 4.4, kind: "gathering", subject: null, focus }]);
    return;
  }
  recut(draft, out.t, [
    out,
    { t: from + 4.4, kind: "runner", subject: "batter" },
    { t: from + 8, kind: "player_close", subject: "P" },
    { t: from + 11, kind: "crowd", subject: null },
    { t: from + 13.4, kind: "runner", subject: "batter" },
    { t: home - 2.4, kind: "gathering", subject: null, focus },
    { t: home + 3.4, kind: "crowd", subject: null },
    { t: home + 5.8, kind: "gathering", subject: null, focus },
  ]);
};

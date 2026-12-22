import type { GroundPoint } from "@feat/broadcast/field/geometry";
import {
  DEFENSIVE_POSITIONS,
  distance,
  dugoutSpot,
  yawToward,
} from "@feat/broadcast/field/geometry";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { cosmeticFor } from "./cosmetic";
import { wayIn } from "./dugoutWay";
import { keepApart } from "./keepApart";
import { routeLength } from "./route";
import type { ScriptDraft } from "./scriptDraft";
import type { Pacing } from "./types";

interface EndOptions {
  over: number;
  pacing: Exclude<Pacing, "instant">;
}

/** Third out: the defense starts in. The next script carries on from wherever they get to. */
export const retireSide = (
  draft: ScriptDraft,
  event: PlayEvent,
  { over, pacing }: EndOptions,
): number => {
  const seconds = { realistic: 4.5, brisk: 1.5, fast: 0.4 }[pacing];
  const team = (1 - event.battingTeam) as 0 | 1;
  const vary = cosmeticFor(`side:${event.inning}:${team}`);
  for (const position of DEFENSIVE_POSITIONS) {
    const actor = draft.get(position);
    // Nobody leaves in the middle of a throw.
    const t0 = Math.max(over - 0.6 + vary.range(0, 0.9), actor.idleFrom);
    const via = wayIn(team, position);
    const metres = routeLength([actor.where(t0).at, ...via]);
    actor.go({ t0, t1: t0 + metres / vary.range(3.2, 4.4), via });
  }
  keepApart(draft.actors.values(), { since: over, until: over + seconds });
  draft.shot({ t: over, kind: "wide", subject: null });
  return over + seconds;
};

/** Final out or walk-off: winners meet in the middle, losers head for the dugout. */
export const finale = (
  draft: ScriptDraft,
  event: PlayEvent,
  { over, pacing }: EndOptions,
): number => {
  const seconds = { realistic: 14, brisk: 8, fast: 3 }[pacing];
  const { score } = event.after;
  const winner = score[0] > score[1] ? 0 : 1;
  const defenseWon = winner !== event.battingTeam;
  const vary = cosmeticFor(`final:${event.after.teams.join()}:${score.join()}`);
  let i = 0;
  for (const actor of draft.actors.values()) {
    const { team, role } = actor.track;
    if (team === null || actor.track.visible[1] < over) continue;
    if (team !== winner) {
      const t0 = over + vary.range(0.4, 1.6);
      const dugout = dugoutSpot(team);
      actor.go({ t0, t1: t0 + distance(actor.where(t0).at, dugout) / 1.7, via: [dugout] });
      continue;
    }
    const angle = (i++ / 10) * Math.PI * 2;
    const center: GroundPoint = defenseWon ? [0, -16] : [3, -3];
    const spot: GroundPoint = [
      center[0] + Math.cos(angle) * 2.1,
      center[1] + Math.sin(angle) * 2.1,
    ];
    const t0 = over - 0.4 + vary.range(0, 0.6);
    const t1 = t0 + distance(actor.where(t0).at, spot) / 5.6 + 0.4;
    actor.go({ t0, t1, via: [spot], yaw: yawToward(spot, center) });
    actor.play(
      role === "P" ? "celebrate" : vary.pick(["celebrate", "high_five"]),
      t1 + 0.2,
      "celebrate",
    );
  }
  draft.shot({ t: over, kind: "infield_action", subject: defenseWon ? "P" : "batter" });
  draft.shot({ t: over + seconds * 0.45, kind: "crowd", subject: null });
  draft.shot({ t: over + seconds * 0.7, kind: "overview", subject: null });
  draft.cue({
    t: over + 0.5,
    kind: "organ",
    piece: winner === 1 ? "victory" : "postgame",
    maxDuration: 30,
  });
  draft.cue({ t: over + 2.5, kind: "booth", beat: "final" });
  return over + seconds;
};

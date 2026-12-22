import { DEFENSIVE_POSITIONS } from "@blipit/scene3d/field/geometry";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { Pacing } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { wayIn, wayOff } from "./dugoutWay";
import { keepApart } from "./keepApart";
import { routeLength } from "./route";
import type { ScriptDraft } from "./scriptDraft";

interface EndOptions {
  over: number;
  pacing: Exclude<Pacing, "instant">;
}

/** Seconds between two people going through the door. */
const IN_TURN = 0.5;

/** Third out: the defense starts in. The next script carries on from wherever they get to. */
export const retireSide = (
  draft: ScriptDraft,
  event: PlayEvent,
  { over, pacing }: EndOptions,
): number => {
  const seconds = { realistic: 4.5, brisk: 1.5, fast: 0.4 }[pacing];
  const team = (1 - event.battingTeam) as 0 | 1;
  const vary = cosmeticFor(`side:${event.inning}:${team}`);
  const ball = draft.ball[draft.ball.length - 1];
  const holder = ball.kind === "held" ? ball.by : null;
  const arrivals: number[] = [];
  for (const position of DEFENSIVE_POSITIONS) {
    const actor = draft.get(position);
    // Nobody leaves in the middle of a throw.
    const t0 = Math.max(over - 0.6 + vary.range(0, 0.9), actor.idleFrom);
    const from = actor.where(t0).at;
    const via = wayOff(team, position);
    const toDoor = routeLength([from, ...wayIn(team, position)]);
    let atDoor = t0 + toDoor / vary.range(3.2, 4.4);
    while (arrivals.some((t) => Math.abs(t - atDoor) < IN_TURN)) atDoor += 0.1;
    arrivals.push(atDoor);
    const t1 = t0 + ((atDoor - t0) * routeLength([from, ...via])) / toDoor;
    actor.go({ t0, t1, via });
    // Whoever has the ball keeps it, behind the wall.
    if (position !== holder) actor.hide(t1);
  }
  keepApart(draft.actors.values(), { since: over, until: over + seconds });
  draft.shot({ t: over, kind: "wide", subject: null });
  return over + seconds;
};

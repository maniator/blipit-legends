import { DEFENSIVE_POSITIONS } from "@feat/broadcast/field/geometry";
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

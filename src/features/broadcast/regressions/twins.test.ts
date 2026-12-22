import { Casting } from "@feat/broadcast/renderer/characters/casting";
import { personId, rostersOf } from "@feat/broadcast/renderer/scene/rosters";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

it.each([3, 9, 11, 42])(
  "no two teammates in a play share a face or a height, game %i",
  async (seed) => {
    const { events } = playGame(seed);
    const casting = new Casting(rostersOf(events[0].before));
    let stage: Stage | null = null;
    const twins: string[] = [];
    let seated = 0;
    for (const event of events) {
      await takeTurn();
      const script = buildPlayScript(event, { stage, pacing: "realistic" });
      stage = stageAfter(script);
      for (const team of [0, 1] as const) {
        const people = script.actors.filter(
          (a) => a.team === team && !/^(coach|exit)_/.test(a.role),
        );
        seated += people.filter((a) => a.role.startsWith("bench_")).length;
        const looks = people.map(({ playerId, role, physique }) => ({
          face: casting.lookOf({
            id: personId(event.before, team, playerId ?? role),
            kind: "player",
          }).face,
          height: physique.height,
        }));
        for (const what of ["face", "height"] as const)
          if (new Set(looks.map((look) => look[what])).size < looks.length)
            twins.push(`#${event.seq} ${what} ${people.map((a) => a.role)}`);
      }
    }
    expect(seated).toBeGreaterThan(100);
    expect(twins).toEqual([]);
  },
  60_000,
);

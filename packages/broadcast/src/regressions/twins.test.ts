import { Casting } from "@blipit/scene3d/renderer/characters/casting";
import people from "@blipit/scene3d/renderer/characters/people.json";
import { expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { personId, rostersOf } from "../renderer/scene/rosters";
import { FULL_SQUAD } from "../timeline/bench";
import { buildPlayScript } from "../timeline/buildScript";
import { isPenCatcher } from "../timeline/bullpen";
import type { Stage } from "../timeline/stage";
import { stageAfter } from "../timeline/stage";

it("has faces enough for a roster of 26, and for a squad filled up with people without a name", () => {
  const faces = people.filter(({ veteran }) => !veteran).length;
  expect(faces).toBeGreaterThanOrEqual(Math.max(26, FULL_SQUAD));
});

it.each([
  { seed: 3 },
  { seed: 9 },
  { seed: 11 },
  { seed: 42 },
  { seed: 3, reserves: 4, relievers: 4 },
  { seed: 9, reserves: 3, relievers: 7 },
  // Twenty-six, as in the majors.
  { seed: 42, reserves: 4, relievers: 12 },
])(
  "no two teammates in a play share a face or a height, %o",
  async ({ seed, ...squad }) => {
    const { events } = playGame(seed, makeMatchupState(undefined, undefined, squad));
    const casting = new Casting(rostersOf(events[0].before));
    let stage: Stage | null = null;
    const crowded = 10 + (squad.reserves ?? 0) + (squad.relievers ?? 0) >= FULL_SQUAD;
    const twins: string[] = [];
    let seated = 0;
    for (const event of events) {
      await takeTurn();
      const script = buildPlayScript(event, { stage, pacing: "realistic" });
      stage = stageAfter(script);
      for (const team of [0, 1] as const) {
        const people = script.actors.filter(
          (a) =>
            a.team === team &&
            a.visible[1] > 0 &&
            !/^(coach|exit)_/.test(a.role) &&
            !isPenCatcher(a.role) &&
            // With this many players, those without a name have to share a face with somebody.
            (a.playerId || !crowded),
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
  300_000,
);

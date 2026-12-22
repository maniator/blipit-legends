import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

const { events } = playGame(11);
const benches = ({ actors }: PlayScript) =>
  actors
    .filter(({ role }) => role.startsWith("bench_"))
    .map(({ team, visible }) => ({ team, visible }));

// Two full dugouts for over a hundred plays take a busy build machine a while.
describe("the dugouts", { timeout: 300_000 }, () => {
  it("are never empty for somebody in the stands, whatever is going on", () => {
    for (const event of events.filter(({ kind }) => kind !== "session").slice(0, 120)) {
      const script = buildPlayScript(event, { stage: null, pacing: "realistic", fromStands: true });
      for (const team of [0, 1]) {
        const seated = benches(script).filter((actor) => actor.team === team);
        // Those who run out to celebrate sit there until they go.
        const mates = script.actors.filter(
          (actor) => actor.team === team && actor.role.startsWith("mate_"),
        );
        const company = seated.length + mates.length;
        expect(company, `#${event.seq} ${event.kind}`).toBeGreaterThan(3);
        for (const { visible } of seated) {
          expect(visible![0]).toBe(0);
          expect(visible![1]).toBeGreaterThan(script.duration);
        }
      }
    }
  });

  it("keep their people from one pitch to the next", () => {
    let stage: Stage | null = null;
    let before: PlayScript | null = null;
    const seats = (script: PlayScript) =>
      new Map(
        script.actors.flatMap(({ role, playerId }) =>
          role.startsWith("bench_") && playerId ? [[role, playerId]] : [],
        ),
      );
    for (const event of events.filter(({ kind }) => kind !== "session").slice(0, 150)) {
      const script = buildPlayScript(event, { stage, pacing: "realistic", fromStands: true });
      const sitting = before && seats(before);
      const left = script.actors.filter(({ role }) => role.startsWith("exit_"));
      expect(left.filter(({ playerId }) => [...(sitting?.values() ?? [])].includes(playerId!)))
        // Nobody who was sitting gets up to walk off.
        .toEqual([]);
      const batter = event.before.batterIndex.join();
      const same =
        before?.event.before.batterIndex.join() === batter && event.inning === before.event.inning;
      // Somebody back from the field may still fill an empty place, and after a home run those on
      // the bench run out from their seats.
      const mates = script.actors.filter(({ role }) => role.startsWith("mate_"));
      const out = new Set(mates.map(({ playerId }) => playerId));
      if (sitting && same)
        for (const [role, id] of sitting)
          if (!out.has(id)) expect(seats(script).get(role)).toBe(id);
      before = script;
      stage = stageAfter(script);
    }
  });

  it("change nothing about the play itself", () => {
    for (const event of events.slice(0, 60)) {
      const onTv = buildPlayScript(event, { stage: null, pacing: "realistic" });
      const inPark = buildPlayScript(event, { stage: null, pacing: "realistic", fromStands: true });
      expect(inPark.cues).toEqual(onTv.cues);
      expect(inPark.ball).toEqual(onTv.ball);
      expect(inPark.duration).toBe(onTv.duration);
    }
  });
});

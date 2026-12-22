import { distance } from "@feat/broadcast/field/geometry";
import { withPlayEvents } from "@feat/gameplay/context/playEvents";
import reducerFactory from "@feat/gameplay/context/reducer";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { behindRail } from "./dugoutWay";
import { sampleRoot } from "./sampling";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

const step = withPlayEvents(reducerFactory(() => {}));

/** Found in review: sent for before the half inning, they walked out over the rail and back in. */
it.each(["realistic", "brisk", "fast"] as const)(
  "a hitter replaced while still in the dugout stays in it, %s",
  (pacing) => {
    let stayed = 0;
    // As many games as it takes to see somebody still inside.
    const plays = function* () {
      for (let seed = 42; seed < 72 && !stayed; seed++) yield* playGame(seed).events;
    };
    for (const last of plays()) {
      const game = last.after;
      const team = game.atBat;
      if (game.gameOver || !("battingTeam" in last) || last.battingTeam === team) continue;
      const payload = {
        teamIdx: team,
        kind: "batter" as const,
        lineupIdx: game.batterIndex[team],
        benchPlayerId: game.rosterBench[team][0],
      };
      const sim = { game, events: [], nextSeq: last.seq + 1 };
      const event = step(sim, { type: "make_substitution", payload }).events.at(-1);
      if (event?.kind !== "pinch_hitter") continue;
      const stage = stageAfter(buildPlayScript(last, { stage: null, pacing }));
      const script = buildPlayScript(event, { stage, pacing });
      const old = script.actors.find(({ playerId }) => playerId === event.outId)!;
      if (!behindRail(sampleRoot(old, 0).at, team)) continue;
      stayed++;
      for (let t = 0; t < Math.min(script.duration, old.visible[1]); t += 0.1)
        expect(behindRail(sampleRoot(old, t).at, team), `#${event.seq} ${t.toFixed(1)}`).toBe(true);
    }
    expect(stayed).toBeGreaterThan(0);
  },
  300_000,
);

/** Found in review: sent up one after another, the second hitter walked through the first. */
it("two hitters sent up in a row pass each other with room to spare, fast", () => {
  let near = 0;
  for (let seed = 1; seed < 40 && near < 5; seed++) {
    let stage: Stage | null = null;
    for (const event of playGame(seed).events) {
      const script = buildPlayScript(event, { stage, pacing: "fast" });
      stage = stageAfter(script);
      if (event.kind !== "pinch_hitter") continue;
      const next = script.actors.find(({ role }) => role === "relief")!;
      const old = script.actors.find(({ playerId }) => playerId === event.outId);
      if (!old || distance(sampleRoot(old, 0).at, sampleRoot(next, 0).at) > 2) continue;
      near++;
      for (let t = 0; t < Math.min(script.duration, old.visible[1]); t += 0.05)
        expect(
          distance(sampleRoot(next, t).at, sampleRoot(old, t).at),
          `game ${seed} #${event.seq} ${t.toFixed(2)}`,
        ).toBeGreaterThan(1);
    }
  }
  expect(near).toBeGreaterThan(2);
}, 60_000);

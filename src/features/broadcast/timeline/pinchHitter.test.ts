import { withPlayEvents } from "@feat/gameplay/context/playEvents";
import reducerFactory from "@feat/gameplay/context/reducer";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { behindRail } from "./dugoutWay";
import { sampleRoot } from "./sampling";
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

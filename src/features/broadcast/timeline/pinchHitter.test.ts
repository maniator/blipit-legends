import { distance } from "@feat/broadcast/field/geometry";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { withPlayEvents } from "@feat/gameplay/context/playEvents";
import reducerFactory from "@feat/gameplay/context/reducer";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { behindRail } from "./dugoutWay";
import { routeLength } from "./route";
import { sampleRoot } from "./sampling";
import { stageAfter } from "./stage";

const step = withPlayEvents(reducerFactory(() => {}));

/** The hitter due up is replaced as a half inning starts. */
const replaceFirst = (last: PlayEvent): PlayEvent | null => {
  const game = last.after;
  const team = game.atBat;
  if (game.gameOver || !("battingTeam" in last) || last.battingTeam === team) return null;
  const payload = {
    teamIdx: team,
    kind: "batter" as const,
    lineupIdx: game.batterIndex[team],
    benchPlayerId: game.rosterBench[team][0],
  };
  const sim = { game, events: [], nextSeq: last.seq + 1 };
  return step(sim, { type: "make_substitution", payload }).events.at(-1) ?? null;
};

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
      const event = replaceFirst(last);
      if (event?.kind !== "pinch_hitter") continue;
      const { team } = event;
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

/** Found in review: a catcher all but in the dugout went round by the plate and back. */
it("a hitter replaced on the way in from the field goes straight on", () => {
  let seen = 0;
  for (let seed = 42; seed < 72 && seen < 5; seed++)
    for (const last of playGame(seed).events) {
      const event = replaceFirst(last);
      if (event?.kind !== "pinch_hitter") continue;
      const stage = stageAfter(buildPlayScript(last, { stage: null, pacing: "realistic" }));
      const { actors } = buildPlayScript(event, { stage, pacing: "realistic" });
      const old = actors.find(({ playerId }) => playerId === event.outId)!;
      if (!old.role.startsWith("exit_")) continue;
      seen++;
      const way = old.path.map(({ at }) => at);
      const straight = distance(way[0], way[way.length - 1]);
      expect(routeLength(way), `seed ${seed} #${event.seq}`).toBeLessThan(straight * 1.15 + 3);
    }
  expect(seen).toBeGreaterThan(0);
}, 300_000);

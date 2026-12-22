import { distance } from "@blipit/scene3d/field/geometry";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { withPlayEvents } from "@feat/gameplay/context/playEvents";
import reducerFactory from "@feat/gameplay/context/reducer";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { behindRail } from "./dugoutWay";
import { routeLength } from "./route";
import type { Stage } from "./stage";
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

/** Nearest that the new hitter comes to anybody else on the grass. */
const nearest = (script: PlayScript): number => {
  const next = script.actors.find(({ role }) => role === "relief")!;
  let least = Infinity;
  for (const other of script.actors) {
    if (other === next || other.role.startsWith("bench_")) continue;
    for (let t = 0; t < Math.min(script.duration, other.visible[1]); t += 0.05)
      if (t >= other.visible[0])
        least = Math.min(least, distance(sampleRoot(next, t).at, sampleRoot(other, t).at));
  }
  return least;
};

/** Found in review: the new hitter walked through the one they replaced. */
it("hitters sent up at Fast pass everybody with room to spare, also three in a row", () => {
  let chains = 0;
  for (const seed of [1, 4, 5]) {
    let stage: Stage | null = null;
    playGame(seed).events.forEach((last, i) => {
      const script = buildPlayScript(last, { stage, pacing: "fast" });
      stage = stageAfter(script);
      if (last.kind === "pinch_hitter")
        expect(nearest(script), `game ${seed} #${last.seq}`).toBeGreaterThan(0.7);
      if (i % 12 || last.after.gameOver) return;
      let [game, before] = [last.after, stage];
      for (let sent = 1; sent <= 3 && game.rosterBench[game.atBat].length; sent++) {
        const team = game.atBat;
        const payload = {
          teamIdx: team,
          kind: "batter" as const,
          lineupIdx: game.batterIndex[team],
          benchPlayerId: game.rosterBench[team].find((id) => !game.lineupOrder[team].includes(id))!,
        };
        const sim = { game, events: [], nextSeq: last.seq + sent };
        const event = step(sim, { type: "make_substitution", payload }).events.at(-1);
        if (event?.kind !== "pinch_hitter") break;
        const next = buildPlayScript(event, { stage: before, pacing: "fast" });
        expect(nearest(next), `game ${seed} #${last.seq}, number ${sent}`).toBeGreaterThan(0.7);
        [game, before] = [event.after, stageAfter(next)];
        if (sent > 1) chains++;
      }
    });
  }
  expect(chains).toBeGreaterThan(10);
}, 60_000);

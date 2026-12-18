import { expect, it } from "vitest";

import { distanceXZ } from "./field";
import { createBroadcastSnapshot, sampleBroadcastIdle, sampleFieldTransition } from "./index";
import { sampleRoutines } from "./routines";
import { game, sequence } from "./transitionFixtures.testHelpers";

it.each([0, 1] as const)(
  "uses team %i's real next two hitters, including wraparound and replacement",
  (team) => {
    const before = { ...game, atBat: team, batterIndex: [8, 8] } as typeof game;
    const prior = createBroadcastSnapshot(before);
    const lineup = before.lineupOrder[team];
    expect(prior.sideline?.find((p) => p.role === "on-deck")?.id).toBe(lineup[0]);
    expect(prior.sideline?.find((p) => p.slot === "in-hole")?.id).toBe(lineup[1]);
    const lineupOrder: typeof game.lineupOrder = [...game.lineupOrder];
    lineupOrder[team] = lineup.map((id, i) => (i === 1 ? "new" : id));
    const replaced = createBroadcastSnapshot({ ...before, lineupOrder });
    expect(replaced.sideline?.find((p) => p.slot === "in-hole")?.id).toBe("new");
    const occupied = createBroadcastSnapshot({
      ...before,
      baseLayout: [1, 0, 0],
      baseRunnerIds: [lineup[1], null, null],
    });
    expect(occupied.sideline?.some((a) => a.id === lineup[1])).toBe(false);
  },
);

it.each([0, 1] as const)(
  "shows one team %s hitter continuously from the dugout to the circle, then into the box",
  (atBat) => {
    const start = { ...game, atBat };
    const next = { ...start, pitchKey: 3, batterIndex: [1, 1] } as typeof game;
    const third = { ...next, pitchKey: 7, batterIndex: [2, 2] } as typeof game;
    const id = start.lineupOrder[atBat][2];
    const source = sampleBroadcastIdle(createBroadcastSnapshot(start));
    let previous = source.players.find((p) => p.id === id)!;
    expect(previous.slot).toBe("in-hole");
    const gestures = new Set<string>();
    for (const change of [sequence(start, next), sequence(next, third)]) {
      for (let step = 0; step <= 220; step++) {
        const p = step / 220;
        const frame = sampleRoutines(sampleFieldTransition(change, p), {
          snapshot: change.snapshot,
          play: change.play!,
          progress: 1,
          transitionProgress: p,
          restMs: 0,
          speed: 6500,
        });
        const keys = frame.players.map((a) => a.team + "/" + a.id);
        expect(new Set(keys).size).toBe(keys.length);
        const current = frame.players.find((a) => a.id === id)!;
        expect(current, "missing at " + p).toBeDefined();
        expect(current.number).toBe(previous.number);
        expect(current.handedness).toBe(previous.handedness);
        expect(distanceXZ(previous.position, current.position)).toBeLessThan(0.18);
        for (const other of frame.players) {
          if (other.routine) gestures.add(other.routine.kind);
          if (other === current) continue;
          expect(
            distanceXZ(other.position, current.position),
            other.id + " at " + p,
          ).toBeGreaterThan(0.62);
        }
        if (current.role === "on-deck" && current.motion === "walk") {
          const [x, , z] = current.position;
          const along = (Math.abs(x) + z) * Math.SQRT1_2;
          const outside = (Math.abs(x) - z) * Math.SQRT1_2;
          if (Math.abs(along - 11.1) < 0.28) expect(outside).toBeLessThan(8.15);
          if (Math.abs(along - 12.9) < 0.28) expect(outside).toBeGreaterThan(9.24);
        }
        previous = current;
      }
    }
    expect(previous.role).toBe("batter");
    expect(gestures.has("accept-bat")).toBe(true);
    expect(gestures.has("offer-bat")).toBe(true);
    expect(gestures.has("weight")).toBe(true);
  },
);

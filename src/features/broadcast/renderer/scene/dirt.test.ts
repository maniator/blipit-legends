import { expect, it } from "vitest";

import { filmGame } from "../../regressions/games.testHelper";
import { Laundry } from "./dirt";

const FALLS = ["slide_feet", "slide_head", "field_dive"];

it("lets uniforms get dirtier through a game, and never cleaner", () => {
  const scripts = filmGame(42);
  const laundry = new Laundry();
  const worn = new Map<string, number>();
  let falls = 0;
  for (const script of scripts) {
    laundry.watch(script);
    for (const track of script.actors) {
      const who = `${track.team}:${track.playerId}`;
      const start = laundry.dirtOf(script, track, 0);
      const end = laundry.dirtOf(script, track, script.duration + 5);
      if (track.team === null) expect(end, "umpires stay clean").toBe(0);
      expect(end).toBeLessThanOrEqual(1);
      expect(start, who).toBeGreaterThanOrEqual(worn.get(who) ?? 0);
      const fell = track.playerId && track.segments.some(({ motion }) => FALLS.includes(motion));
      if (fell && start < 0.6) {
        falls++;
        expect(end, `${who} went to ground`).toBeGreaterThan(start + 0.3);
      } else if (!fell) expect(end).toBe(start);
      worn.set(who, end);
    }
  }
  expect(falls).toBeGreaterThan(0);
  const first = scripts[0].actors.map((track) => laundry.dirtOf(scripts[0], track, 0));
  expect(Math.max(...first), "a replay of the first play is clean again").toBe(0);
}, 30_000);

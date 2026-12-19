import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { expect, it } from "vitest";

import { RELEASE, sampleBattery } from "./battery";
import { createBroadcastSnapshot } from "./index";
import { DELIVERY, GATHER } from "./pitchMotion";
import type { BroadcastPlay } from "./types";

it("gives each pitcher a repeatable gather and shorter lift from the stretch without retiming flight", () => {
  const before = createBroadcastSnapshot(createFreshGameState(["away", "home"]));
  const play: BroadcastPlay = {
    before,
    after: before,
    kind: "called-strike",
    pitchType: "fastball",
    contact: "fly",
    eventKey: "rhythm",
    swung: false,
    intentionalWalk: false,
    halfChanged: false,
    walkOff: false,
  };
  const pitcher = before.players.find((player) => player.role === "pitcher")!;
  const rhythms = new Set<number>();
  for (const id of ["actor-126", "A", "player-42", "short"]) {
    pitcher.id = id + "-pitcher";
    const sample = (ms: number) => sampleBattery(play, (ms / 1100) * RELEASE);
    const windup = sample(310);
    rhythms.add(windup.delivery);
    const release = sampleBattery(play, RELEASE);
    expect(release.delivery).toBe(DELIVERY);
    const flight = sampleBattery(play, RELEASE + 0.1);
    before.players.push({ ...pitcher, id: "runner", role: "runner", base: 1 });
    expect(sample(310).delivery).toBeLessThan(windup.delivery);
    expect(sampleBattery(play, RELEASE).ball).toEqual(release.ball);
    expect(sampleBattery(play, RELEASE + 0.1).ball).toEqual(flight.ball);
    let last = 0;
    for (let ms = 10; ms <= 1100; ms += 10) {
      const { delivery, pitcher: hands } = sample(ms);
      expect(delivery).toBeGreaterThan(last);
      if (delivery <= GATHER) expect(hands.squeeze).toBe(1);
      last = delivery;
    }
    before.players.pop();
    expect(sample(310)).toEqual(windup);
  }
  expect(rhythms.size).toBe(4);
});

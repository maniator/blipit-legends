import type { OrganPiece } from "@blipit/scene3d/timeline/types";
import { describe, expect, it } from "vitest";

import type { Performance } from "./arrange";
import { createOrganIdentity } from "./identity";
import { createOrganist } from "./organist";
import { interpret } from "./perform";
import { REPERTOIRE } from "./repertoire";

const PARKS = ["Mesa Foxes", "Harbor Kites", "Dune Owls"];
/** Every kind of tune at three parks, in short breaks and long ones. */
const performances: { name: string; performance: Performance }[] = PARKS.flatMap((park) =>
  (Object.keys(REPERTOIRE) as OrganPiece[]).flatMap((piece) =>
    [4, 9, 18, 40].flatMap((seconds) => {
      const choice = createOrganist(park, createOrganIdentity(park)).choose(piece, seconds);
      return choice ? [{ name: `${piece} ${seconds}`, performance: choice.performance }] : [];
    }),
  ),
);
const each = (check: (performance: Performance, bright: boolean, name: string) => void) => {
  expect(performances.length).toBeGreaterThan(60);
  for (const { name, performance } of performances)
    for (const bright of [true, false]) check(performance, bright, name);
};

describe("how the organist plays", () => {
  it("keeps every written note, in tune and in time", () => {
    each((performance, bright, name) => {
      const { notes } = interpret(performance, { seed: name, bright });
      for (const written of performance.notes) {
        const heard = notes.some(
          ({ midi, at, part }) =>
            midi === written.midi && part === written.part && Math.abs(at - written.at) < 0.08,
        );
        expect(heard, `${name}: ${JSON.stringify(written)}`).toBe(true);
      }
    });
  });

  it("starts nothing early and holds nothing past the end", () => {
    each((performance, bright, name) => {
      const { notes, swell, rotor } = interpret(performance, { seed: name, bright });
      for (const { at, length } of notes) {
        expect(at, name).toBeGreaterThanOrEqual(0);
        expect(at + length, name).toBeLessThanOrEqual(performance.duration);
      }
      for (const { at } of [...swell, ...rotor]) expect(at, name).toBeGreaterThanOrEqual(0);
    });
  });

  it("goes through its notes and pedals in order", () => {
    const inOrder = (steps: readonly { at: number }[]) =>
      steps.every(({ at }, i) => i === 0 || at >= steps[i - 1].at);
    each((performance, bright, name) => {
      const { notes, swell, rotor } = interpret(performance, { seed: name, bright });
      expect([notes, swell, rotor].map(inOrder), name).toEqual([true, true, true]);
    });
  });

  it("ends with the speaker spinning fast", () => {
    each((performance, bright, name) => {
      expect(interpret(performance, { seed: name, bright }).rotor.at(-1)?.fast, name).toBe(true);
    });
  });

  it("keeps the swell pedal within a gentle range", () => {
    each((performance, bright, name) => {
      for (const { gain } of interpret(performance, { seed: name, bright }).swell) {
        expect(gain, name).toBeGreaterThan(0.6);
        expect(gain, name).toBeLessThan(1.2);
      }
    });
  });

  it("plays the same tune the same way for one seed, and another way for the next", () => {
    const { performance } = performances.find(({ name }) => name === "stretch 40")!;
    const played = (seed: string) => JSON.stringify(interpret(performance, { seed, bright: true }));
    expect(played("a")).toBe(played("a"));
    expect(played("a")).not.toBe(played("b"));
  });
});

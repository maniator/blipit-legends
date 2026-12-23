import { expect, it } from "vitest";

import { filmGame } from "./games.testHelper";

/** The board behind the plate turns with the first play of a half inning. Nobody should see it. */
it("starts no half inning with a picture of the board behind the plate", () => {
  const seen = [3, 42].flatMap((seed) => {
    const scripts = filmGame(seed);
    const starts = scripts.filter(({ event }, i) => {
      const before = scripts[i - 1]?.event.before;
      return (
        before && (before.inning !== event.before.inning || before.atBat !== event.before.atBat)
      );
    });
    expect(starts.length).toBeGreaterThan(14);
    return starts.filter(({ shots }) => ["center_field", "plate_zone"].includes(shots[0]!.kind));
  });
  expect(seen).toEqual([]);
});

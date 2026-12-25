import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { State } from "@feat/gameplay/context/index";
import { expect, it } from "vitest";

import { makeMatchupState } from "@test/helpers/broadcast";

import { coverWait } from "./coverage";
import { weariness } from "./weariness";

const pictures = (state: State, seconds: number) =>
  Array.from({ length: 60 }, (_, i) =>
    coverWait(state, { occasion: "between_pitches", seconds, vary: cosmeticFor(`wait ${i}`) }),
  );

const fresh = makeMatchupState();
const tired: State = { ...fresh, pitcherPitchCount: [130, 130], pitcherBattersFaced: [36, 36] };

it.each([5, 9])("a tired pitcher is in every wait of %i seconds", (seconds) => {
  expect(weariness(tired)).toBeGreaterThan(0.3);
  expect(weariness(fresh)).toBe(0);
  const shows = (state: State) =>
    pictures(state, seconds).filter((looks) => looks.some(({ subject }) => subject === "P")).length;
  expect(shows(tired)).toBe(60);
  expect(shows(fresh)).toBeLessThan(50);
});

it.each([12, 18, 25, 32, 45])(
  "a stretch of %i seconds never shows the crowd twice running",
  (s) => {
    for (let i = 0; i < 400; i++) {
      const vary = cosmeticFor(`stretch ${i}`);
      const kinds = coverWait(fresh, { occasion: "stretch", seconds: s, vary }).map((l) => l.kind);
      expect(kinds.join(" ")).not.toContain("crowd crowd");
    }
  },
);

it("an away stretch with room for one look keeps only the opening skyline", () => {
  const looks = coverWait(fresh, {
    occasion: "stretch",
    seconds: 1,
    vary: cosmeticFor("stretch away one"),
    away: true,
  });
  expect(looks).toHaveLength(1);
  expect(looks[0].kind).toBe("skyline");
});

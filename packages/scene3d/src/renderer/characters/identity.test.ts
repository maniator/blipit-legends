import { describe, expect, it } from "vitest";

import { createIdentity } from "./identity";
import people from "./people.json";

describe("createIdentity", () => {
  it("keeps all selected facial hair on every face, including photographed beards", () => {
    for (const { face } of people) {
      for (const beard of [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ] as const) {
        const look = { face, tint: 1, beard };
        expect(createIdentity({ id: "p1", kind: "player" }, look).beard, face).toEqual(beard);
      }
    }
  });
});

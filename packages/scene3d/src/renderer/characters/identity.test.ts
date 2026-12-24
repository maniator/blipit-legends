import { describe, expect, it } from "vitest";

import { createIdentity } from "./identity";

describe("createIdentity", () => {
  it("does not layer an added beard over a face with facial hair already in its photo", () => {
    const look = { face: "sports-male-01", tint: 1, beard: [0.5, 0.5, 0] as const };
    expect(createIdentity({ id: "p1", kind: "player" }, look).beard).toEqual([0, 0, 0]);
    expect(
      createIdentity({ id: "p1", kind: "player" }, { ...look, face: "sports-male-02" }).beard,
    ).toEqual(look.beard);
  });
});

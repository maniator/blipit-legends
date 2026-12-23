import { describe, expect, it } from "vitest";

import { errorsLine } from "./errorsLine";

const carter = { playerId: "p1", name: "Devon Carter" };
const henderson = { playerId: "p2", name: "Cole Henderson" };

describe("errorsLine", () => {
  it("names everyone once, in the order of their first error, with a number from two on", () => {
    expect(errorsLine([carter, henderson, carter])).toBe("Devon Carter 2, Cole Henderson");
  });

  it("keeps two players with the same name apart", () => {
    expect(errorsLine([carter, { ...henderson, name: carter.name }])).toBe(
      "Devon Carter, Devon Carter",
    );
  });

  it("is empty without errors", () => {
    expect(errorsLine([])).toBe("");
  });
});

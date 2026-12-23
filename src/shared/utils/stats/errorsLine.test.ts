import { describe, expect, it } from "vitest";

import { errorsLine } from "./errorsLine";

describe("errorsLine", () => {
  it("names everyone once, in the order of their first error, with a number from two on", () => {
    expect(errorsLine(["Devon Carter", "Cole Henderson", "Devon Carter"])).toBe(
      "Devon Carter 2, Cole Henderson",
    );
  });

  it("is empty without errors", () => {
    expect(errorsLine([])).toBe("");
  });
});

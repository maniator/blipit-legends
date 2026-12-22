import { describe, expect, it } from "vitest";

import { focusFor } from "./PictureFinish";

describe("focusFor", () => {
  it("throws the background out of focus on a tight close-up", () => {
    expect(focusFor(9, 20).strength).toBeGreaterThan(0.5);
    expect(focusFor(60, 5).strength).toBe(1);
  });

  it("keeps a wide view of the whole field sharp", () => {
    expect(focusFor(80, 40).strength).toBe(0);
    expect(focusFor(9, 60).strength).toBe(0);
  });

  it("focuses on the subject", () => {
    expect(focusFor(23, 12).metres).toBe(23);
  });
});

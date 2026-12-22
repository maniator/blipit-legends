import { describe, expect, it } from "vitest";

import * as report from "../../scripts/broadcast/booth/report.mjs";

const drawn = { before: "drawn", after: "drawn", problem: null, changed: 0 };
const same = { ...drawn, title: "Scoreboard" };
const changed = { ...drawn, title: "Batter", changed: 5000 };
const fresh = { ...drawn, title: "Umpire", before: null };
const hidden = { ...drawn, title: "Catcher", problem: "the player does not show" };
const undrawn = { ...drawn, title: "Fans", after: null };

describe("photo booth report", () => {
  it("fails on a missing player, an undrawn picture or a file that did not load", () => {
    expect(report.problemsOf([same, hidden, undrawn], ["people.glb did not load (404)"])).toEqual([
      "Catcher: the player does not show",
      "Fans: could not be drawn",
      "people.glb did not load (404)",
    ]);
  });

  it("never fails because something looks different or is new", () => {
    expect(report.problemsOf([same, changed, fresh], [])).toEqual([]);
  });

  it("asks for a look only when there is something to see", () => {
    expect(report.worthALook([same], [])).toBe(false);
    expect(report.worthALook([same, changed], [])).toBe(true);
    expect(report.worthALook([same, fresh], [])).toBe(true);
    expect(report.worthALook([], ["The page did not open"])).toBe(true);
  });

  it("sorts the pictures and links to them", () => {
    const text = report.describe([same, changed, fresh], [], "https://example.com/pictures");
    expect(text.startsWith(report.MARKER)).toBe(true);
    expect(text).toContain("(https://example.com/pictures)");
    expect(text).toContain("Changed: Batter.");
    expect(text).toContain("New, with nothing to compare: Umpire.");
    expect(text).toContain("Same as before: Scoreboard.");
    expect(text).not.toContain("did not load");
  });

  it("lists what is missing, also when there are no pictures to link to", () => {
    const text = report.describe([hidden], ["people.glb did not load (404)"]);
    expect(text).toContain("- Catcher: the player does not show\n- people.glb did not load (404)");
    expect(text).not.toContain("See the pictures");
  });

  it("says when the older version could not be drawn, without failing for it", () => {
    const text = report.describe([fresh], [], undefined, ["the page did not open"]);
    expect(text).toContain("version before this change:\n- the page did not open");
  });

  it("does not link to a sheet with nothing on it", () => {
    expect(report.describe([same], [], "https://example.com/p")).not.toContain("example.com");
  });
});

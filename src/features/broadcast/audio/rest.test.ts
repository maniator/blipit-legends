import { describe, expect, it } from "vitest";

import { createRest } from "./rest";

describe("words that rest after they are said", () => {
  it("takes whichever was said longest ago, and nothing while all of them rest", () => {
    const rest = createRest<string>(100);
    expect(rest.take(["a", "b"], 0)).toBe("a");
    expect(rest.take(["a", "b"], 10)).toBe("b");
    expect(rest.take(["a", "b"], 99)).toBeNull();
    expect(rest.take(["a", "b"], 100)).toBe("a");
    expect(rest.take(["a", "b"], 105)).toBeNull();
    expect(rest.take(["a", "b"], 110)).toBe("b");
  });

  it("has nothing to say when there is nothing", () => {
    expect(createRest().take([], 0)).toBeNull();
  });
});

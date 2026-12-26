import { describe, expect, it } from "vitest";

import { playRestlessly } from "@test/helpers/restlessManager";

/*
 * No order gets lost (FR-17). A few games here; scripts/new-engine/no-lost-order.ts plays the
 * 10,000 that the requirement asks for.
 */
const GAMES = 4;

describe("a restless manager", () => {
  it("loses no order", () => {
    const lost: string[] = [];
    let orders = 0;
    for (let seed = 1; seed <= GAMES; seed++) orders += playRestlessly(seed, lost);
    expect(lost).toEqual([]);
    expect(orders).toBeGreaterThan(GAMES * 10);
  }, 60_000);
});

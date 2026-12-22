import { describe, expect, it } from "vitest";

import { isGamePath, leagueGamePath } from "./gamePath";

describe("isGamePath", () => {
  it.each(["/game", "/game/", leagueGamePath("sg_1")])("knows %s as a game", (path) => {
    expect(isGamePath(path)).toBe(true);
  });

  it.each(["/", "/games", "/leagues/s_1", "/saves"])("knows %s as something else", (path) => {
    expect(isGamePath(path)).toBe(false);
  });
});

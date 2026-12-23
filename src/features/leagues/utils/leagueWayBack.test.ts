import { beforeEach, describe, expect, it, vi } from "vitest";

import { leagueWayBack, rememberLeagueOpenedFrom } from "./leagueWayBack";

describe("leagueWayBack", () => {
  beforeEach(() => sessionStorage.clear());

  it("leads to the leagues page unless the league was opened from home", () => {
    expect(leagueWayBack().to).toBe("/leagues");
    rememberLeagueOpenedFrom("home");
    expect(leagueWayBack()).toEqual({ to: "/", text: "← Home", label: "Back to home" });
    rememberLeagueOpenedFrom("leagues");
    expect(leagueWayBack().to).toBe("/leagues");
  });

  it("leads to the leagues page when the browser keeps nothing", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("sessionStorage", { setItem: blocked, getItem: blocked });
    expect(() => rememberLeagueOpenedFrom("home")).not.toThrow();
    expect(leagueWayBack().to).toBe("/leagues");
    vi.unstubAllGlobals();
  });
});

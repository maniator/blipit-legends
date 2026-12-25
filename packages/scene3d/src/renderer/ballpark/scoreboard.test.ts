import { afterEach, expect, it, vi } from "vitest";

import type { TeamLook } from "../types";
import { designFor } from "./design";
import { MeshBuilder } from "./meshBuilder";
import { createScoreboard } from "./scoreboard";

const LOOKS = ["AWY", "HAW"].map((abbreviation, i) => ({
  primary: "#113355",
  secondary: "#ffffff",
  home: i === 1,
  abbreviation,
})) as [TeamLook, TeamLook];

const saved = {
  id: "ct_a",
  name: "Hawks",
  city: "Lakewood",
  colors: { primary: "#14305e", secondary: "#ffd700" },
};

/** Everything written on the boards when the park is built. */
const written = (home: TeamLook): string[] => {
  const said: string[] = [];
  const g = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, name) => {
      if (name === "fillText") return (text: string) => said.push(text);
      if (name === "measureText") return (text: string) => ({ width: text.length * 10 });
      if (name === "createLinearGradient" || name === "createRadialGradient")
        return () => ({ addColorStop: () => {} });
      return () => {};
    },
    set: () => true,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(g as never);
  createScoreboard({
    design: designFor("ribbon", home),
    teams: [LOOKS[0], home],
    builders: { painted: new MeshBuilder(), metal: new MeshBuilder() },
    brightness: 1,
    small: true,
  }).dispose();
  return said;
};

afterEach(() => vi.restoreAllMocks());

it("cheers for the home team by its name on the ribbon boards", () => {
  expect(written({ ...LOOKS[1], logo: saved })).toContain("LET'S GO HAWKS");
});

it("cheers with the letters of a team that isn't saved any more", () => {
  expect(written(LOOKS[1])).toContain("LET'S GO HAW");
});

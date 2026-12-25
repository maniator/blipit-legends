import { beforeAll, describe, expect, it } from "vitest";

import type { JerseyFront } from "@storage/types";

import { drawUniformLogos } from "./drawUniformLogos";

const field = { primary: "#0a7f3c", secondary: "#c8102e", home: true };
const logo = {
  id: "ct_a",
  name: "Foxes",
  city: "Pomona",
  colors: { primary: "#14305e", secondary: "#ffd700" },
};

describe("drawUniformLogos", () => {
  // Loading the drawings for the first time can take longer than a test waits.
  beforeAll(() => import("./art"));

  it("draws a mascot and a cap letter", async () => {
    const drawings = (await drawUniformLogos({ ...field, logo }))!;
    expect(drawings.mascot).toMatch(/^<svg /);
    expect(drawings.letter).toMatch(/^<svg /);
    expect(drawings.mascot).not.toBe(drawings.letter);
  });

  it("takes the colors on the field, not the ones the team saved", async () => {
    const { mascot } = (await drawUniformLogos({ ...field, logo }))!;
    expect(mascot).toContain(field.primary);
    expect(mascot).not.toContain(logo.colors.primary);
  });

  it("draws only the front of the jersey for a team with plain caps and sleeves", async () => {
    const hidden = { mascot: "fox", hiddenOnUniforms: true } as const;
    expect(await drawUniformLogos({ ...field, logo: { ...logo, logo: hidden } })).toBeNull();
    const jersey = { front: "bigMascot" } as const;
    const drawings = await drawUniformLogos({ ...field, logo: { ...logo, logo: hidden, jersey } });
    expect(drawings).toEqual({ chest: { size: "big", picture: expect.stringMatching(/^<svg /) } });
  });

  it("puts the hat logo on the chest in the club's color, on white and on gray", async () => {
    const home = (await drawUniformLogos({ ...field, logo }))!;
    const road = (await drawUniformLogos({ ...field, home: false, logo }))!;
    expect(home.chest!.size).toBe("small");
    expect(road.chest!.size).toBe("small");
    expect(home.letter).toBe(road.letter);
    // Green reads on white. Neither green nor red clears 3:1 on gray, so those letters are black.
    expect(home.chest!.picture).toContain(field.primary);
    expect(road.chest!.picture).toContain("#17181b");
    expect(road.chest!.picture).not.toBe(road.letter);
  });

  it("puts the picked mascot on the chest, or nothing for the short name", async () => {
    const chestWith = async (front: JerseyFront) =>
      (await drawUniformLogos({ ...field, logo: { ...logo, jersey: { front } } }))!.chest;
    expect((await chestWith("smallMascot"))!.size).toBe("small");
    expect((await chestWith("bigMascot"))!.size).toBe("big");
    expect(await chestWith("shortName")).toBeUndefined();
  });

  it("draws nothing for a team that isn't saved", async () => {
    expect(await drawUniformLogos(field)).toBeNull();
  });
});

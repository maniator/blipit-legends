import { beforeAll, describe, expect, it } from "vitest";

import { drawUniformLogos } from "./drawUniformLogos";

const field = { primary: "#0a7f3c", secondary: "#c8102e" };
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

  it("draws nothing for a team that took its logo off the uniforms", async () => {
    const plain = { ...logo, logo: { mascot: "fox", hiddenOnUniforms: true } as const };
    expect(await drawUniformLogos({ ...field, logo: plain })).toBeNull();
  });

  it("draws nothing for a team that isn't saved", async () => {
    expect(await drawUniformLogos(field)).toBeNull();
  });
});

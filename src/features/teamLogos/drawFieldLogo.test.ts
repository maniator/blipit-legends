import { beforeAll, describe, expect, it } from "vitest";

import { drawFieldLogo } from "./drawFieldLogo";

const field = { primary: "#0a7f3c", secondary: "#c8102e" };
const logo = {
  id: "ct_a",
  name: "Foxes",
  city: "Pomona",
  colors: { primary: "#14305e", secondary: "#ffd700" },
};

describe("drawFieldLogo", () => {
  // Loading the drawings for the first time can take longer than a test waits.
  beforeAll(() => import("./art"));

  it("draws the team's mascot in the colors on the field", async () => {
    const svg = await drawFieldLogo({ ...field, logo });
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain(field.primary);
    expect(svg).not.toContain(logo.colors.primary);
  });

  it("draws the picked mascot, also for a team that keeps it off its uniforms", async () => {
    const picked = { mascot: "narwhal", hiddenOnUniforms: true } as const;
    const svg = await drawFieldLogo({ ...field, logo: { ...logo, logo: picked } });
    expect(svg).toMatch(/^<svg /);
    expect(svg).not.toBe(await drawFieldLogo({ ...field, logo }));
  });

  it("draws nothing for a team that isn't saved", async () => {
    expect(await drawFieldLogo(field)).toBeNull();
  });
});

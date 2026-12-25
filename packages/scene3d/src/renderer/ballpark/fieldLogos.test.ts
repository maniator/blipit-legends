import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TeamLook } from "../types";
import { BLIPIT_LOGO, loadFieldLogos, plainLogo } from "./fieldLogos";

const home: TeamLook = {
  primary: "#14305e",
  secondary: "#c8102e",
  home: true,
  abbreviation: "POM",
};
const options = { quality: "medium", anisotropy: 4 } as const;

const drawn: string[] = [];
let decode = async (): Promise<void> => {};

beforeEach(() => {
  drawn.length = 0;
  decode = async () => {};
  class Picture {
    src = "";
    decode = () => {
      drawn.push(decodeURIComponent(this.src.split(",")[1]));
      return decode();
    };
  }
  vi.stubGlobal("Image", Picture);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
    getImageData: (_x: number, _y: number, width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    }),
  } as never);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the logos on the field", () => {
  it("are the game's own and the home team's, in that order", async () => {
    const draw = vi.fn(async () => '<svg id="fox"/>');
    const texture = await loadFieldLogos(home, { ...options, draw });
    expect(draw).toHaveBeenCalledWith(home);
    expect(texture.image).toMatchObject({ width: 1024, height: 512 });
    expect(drawn).toHaveLength(2);
    expect(drawn[0]).toContain(BLIPIT_LOGO.slice(5));
    expect(drawn[1]).toContain('id="fox"');
  });

  it("show the team's letters when it has no logo, or its logo can't be drawn", async () => {
    const letters = plainLogo(home).slice(5);
    await loadFieldLogos(home, options);
    await loadFieldLogos(home, { ...options, draw: async () => null });
    await loadFieldLogos(home, { ...options, draw: () => Promise.reject(new Error("no")) });
    expect([drawn[1], drawn[3], drawn[5]].map((svg) => svg.endsWith(letters))).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("leave the grass plain in a browser that can't draw them", async () => {
    decode = () => Promise.reject(new Error("no SVG here"));
    const texture = await loadFieldLogos(home, options);
    expect(texture.image).toBeFalsy();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect((await loadFieldLogos(home, options)).image).toBeFalsy();
  });
});

describe("a team without a logo", () => {
  it("gets its letters in its own colors, whatever they are", () => {
    const svg = plainLogo({ ...home, abbreviation: '<A&"' });
    expect(svg).toContain(home.primary);
    expect(svg).toContain(home.secondary);
    expect(svg).toContain(">&#60;A&#38;&#34;</text>");
  });
});

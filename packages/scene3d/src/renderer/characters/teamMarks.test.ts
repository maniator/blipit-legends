import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DrawLogos, TeamLook } from "../types";
import { CHEST_LOGOS } from "./decals";
import { bleedEdges, type TeamMark, TeamMarks } from "./teamMarks";

const look: TeamLook = {
  primary: "#14305e",
  secondary: "#c8102e",
  home: true,
  abbreviation: "POM",
  logo: { id: "ct_a", name: "Foxes", city: "Pomona", colors: { primary: "#1", secondary: "#2" } },
};
const other = (id: string): TeamLook => ({ ...look, logo: { ...look.logo!, id } });

/** Which of the mascot, the cap letter and the chest logo are there. */
const shownOn = ({ shown }: TeamMark) => shown.value.toArray();
const NONE = [0, 0, 0];
const ALL = [1, 1, 1];

const drawLogos = vi.fn<DrawLogos>();

/** What was drawn, in order, as SVG. */
const drawings: string[] = [];
const drawImage = vi.fn();
let pixel = 0;
const getImageData = vi.fn((_x: number, _y: number, width: number, height: number) => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4).fill(pixel),
}));
let decode = async (_: string) => {};

beforeEach(() => {
  drawings.length = 0;
  drawImage.mockClear();
  getImageData.mockClear();
  pixel = 0;
  drawLogos.mockReset().mockImplementation(async ({ primary }) => ({
    mascot: `<svg id="mascot" fill="${primary}"/>`,
    letter: `<svg id="letter" fill="${primary}"/>`,
    chest: { picture: `<svg id="chest" fill="${primary}"/>`, size: "small" },
  }));
  decode = async () => {};
  class Picture {
    src = "";
    decode = () => {
      drawings.push(decodeURIComponent(this.src.split(",")[1]));
      return decode(this.src);
    };
  }
  vi.stubGlobal("Image", Picture);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
    getImageData,
  } as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a team's logo on its uniforms", () => {
  it("is drawn once for the whole team, with the mascot, cap letter and chest logo in a row", async () => {
    const onDrawn = vi.fn();
    const marks = new TeamMarks({ quality: "medium", drawLogos, onLogo: onDrawn });
    const mark = marks.of(look)!;
    expect(shownOn(mark), "the plain letters stay until then").toEqual(NONE);
    expect(marks.of({ ...look })).toBe(mark);
    await vi.waitFor(() => expect(onDrawn).toHaveBeenCalledTimes(1));
    expect(shownOn(mark)).toEqual(ALL);
    expect(mark.chest.value.toArray()).toEqual(CHEST_LOGOS.small);
    expect(mark.map.value.image).toMatchObject({ width: 768, height: 256 });
    expect(drawings).toHaveLength(3);
    expect(drawings[0]).toMatch(/^<svg width="256" height="256" id="mascot"/);
    expect(drawImage.mock.calls.map((call) => call.slice(1))).toEqual([
      [0, 0, 256, 256],
      [256, 0, 256, 256],
      [512, 0, 256, 256],
    ]);
    marks.dispose();
  });

  it("is drawn apart for the road, where the shirt has another color", () => {
    const marks = new TeamMarks({ quality: "low", drawLogos });
    expect(marks.of({ ...look, home: false })).not.toBe(marks.of(look));
    expect(drawLogos.mock.calls.map(([{ home }]) => home)).toEqual([false, true]);
    marks.dispose();
  });

  it("shows only what the team wears", async () => {
    const letter = `<svg id="letter"/>`;
    const mascot = `<svg id="mascot"/>`;
    const chest = { picture: `<svg id="chest"/>`, size: "big" as const };
    for (const [worn, shown] of [
      [{ mascot, letter }, [1, 1, 0]],
      [{ chest }, [0, 0, 1]],
    ] as const) {
      drawLogos.mockResolvedValue(worn);
      const marks = new TeamMarks({ quality: "low", drawLogos });
      const mark = marks.of(look)!;
      await vi.waitFor(() => expect(shownOn(mark)).toEqual(shown));
      if ("chest" in worn) expect(mark.chest.value.toArray()).toEqual(CHEST_LOGOS.big);
      marks.dispose();
    }
  });

  it("is drawn again when the team changes its colors", async () => {
    const marks = new TeamMarks({ quality: "low", drawLogos });
    const first = marks.of(look);
    expect(marks.of({ ...look, primary: "#0a7f3c" })).not.toBe(first);
    expect(drawLogos).toHaveBeenLastCalledWith(expect.objectContaining({ primary: "#0a7f3c" }));
    marks.dispose();
  });

  it("leaves the plain letter for a team that wears no logo", async () => {
    drawLogos.mockResolvedValue(null);
    const onDrawn = vi.fn();
    const mark = new TeamMarks({ quality: "low", drawLogos, onLogo: onDrawn }).of(look)!;
    await new Promise((resolve) => setTimeout(resolve));
    expect(shownOn(mark)).toEqual(NONE);
    expect(onDrawn).not.toHaveBeenCalled();
  });

  it("is missing for umpires and for teams that aren't saved", () => {
    const marks = new TeamMarks({ quality: "medium", drawLogos });
    expect(marks.of(null)).toBeNull();
    expect(marks.of({ ...look, logo: undefined })).toBeNull();
    expect(new TeamMarks({ quality: "medium" }).of(look)).toBeNull();
  });

  it("leaves the plain letter when it can't be drawn", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    decode = () => Promise.reject(new Error("no picture"));
    const onDrawn = vi.fn();
    const mark = new TeamMarks({ quality: "medium", drawLogos, onLogo: onDrawn }).of(look)!;
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(shownOn(mark)).toEqual(NONE);
    expect(onDrawn).not.toHaveBeenCalled();
  });

  it("is tried again for the next player after it failed", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    decode = () => Promise.reject(new Error("no picture"));
    const marks = new TeamMarks({ quality: "medium", drawLogos });
    const first = marks.of(look)!;
    await vi.waitFor(() => expect(marks.of(look)).not.toBe(first));
    decode = async () => {};
    await vi.waitFor(() => expect(shownOn(marks.of(look)!)).toEqual(ALL));
    marks.dispose();
  });

  it("leaves the plain letter in a browser that makes up the pixels of a drawing", async () => {
    pixel = 200;
    const onDrawn = vi.fn();
    const mark = new TeamMarks({ quality: "medium", drawLogos, onLogo: onDrawn }).of(look)!;
    await vi.waitFor(() => expect(getImageData).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    expect(shownOn(mark)).toEqual(NONE);
    expect(drawings).toHaveLength(0);
  });

  it("changes nothing when it arrives after the game closed", async () => {
    let finish = () => {};
    decode = () => new Promise((resolve) => (finish = resolve));
    const onDrawn = vi.fn();
    const marks = new TeamMarks({ quality: "medium", drawLogos, onLogo: onDrawn });
    const mark = marks.of(look)!;
    await vi.waitFor(() => expect(drawings).toHaveLength(1));
    marks.dispose();
    decode = async () => {};
    finish();
    await vi.waitFor(() => expect(drawImage).toHaveBeenCalledTimes(3));
    await new Promise((resolve) => setTimeout(resolve));
    expect(shownOn(mark)).toEqual(NONE);
    expect(onDrawn).not.toHaveBeenCalled();
  });

  it("isn't kept forever while someone tries colors in the editor", () => {
    const marks = new TeamMarks({ quality: "medium", drawLogos });
    const first = marks.of(other("ct_0"))!;
    const freed = vi.fn();
    first.map.value.addEventListener("dispose", freed);
    for (let i = 1; i <= 6; i++) marks.of(other(`ct_${i}`));
    expect(freed).toHaveBeenCalledTimes(1);
    expect(marks.of(other("ct_6"))).toBe(marks.of(other("ct_6")));
    expect(marks.of(other("ct_0"))).not.toBe(first);
    marks.dispose();
  });
});

describe("bleedEdges", () => {
  it("gives see-through pixels the color of the edge of their own drawing", () => {
    const edge = [200, 100, 50, 128];
    const other = [10, 20, 30, 128];
    const solid = [9, 9, 9, 255];
    const hole = [0, 0, 0, 0];
    // Three drawings of two pixels.
    const data = new Uint8ClampedArray([edge, hole, solid, hole, hole, other].flat());
    bleedEdges({ data, width: 6, height: 1 } as ImageData);
    const filled = [edge, [200, 100, 50, 0], solid, hole, [10, 20, 30, 0], other];
    expect([...data]).toEqual(filled.flat());
  });
});

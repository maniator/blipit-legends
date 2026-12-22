import { describe, expect, it } from "vitest";

import type { TeamColors } from "@storage/types";

import type { LogoTeam, LogoVariant } from "../types";
import { drawMascot, MASCOT_OPTIONS } from "./index";
import { POSES } from "./poses/poses";

const VARIANTS: readonly LogoVariant[] = ["full", "small", "cap"];
const BLUE_AND_GOLD: TeamColors = { primary: "#1757a6", secondary: "#f0b323" };
const EXTREME_COLORS: readonly TeamColors[] = [
  { primary: "#000000", secondary: "#000000" },
  { primary: "#ffffff", secondary: "#ffffff" },
  { primary: "#00ff00", secondary: "#ff00ff" },
  { primary: "#fff8ea", secondary: "#000" },
  { primary: "not a color", secondary: "" },
];

const makeTeam = (overrides: Partial<LogoTeam> = {}): LogoTeam => ({
  id: "ct_1",
  city: "Pomona",
  nickname: "Maurices",
  colors: BLUE_AND_GOLD,
  ...overrides,
});

const idsIn = (svg: string): string[] => [...svg.matchAll(/\sid="([^"]*)"/g)].map(([, id]) => id);

const referencesIn = (svg: string): string[] =>
  [...svg.matchAll(/url\(#([^)]*)\)|href="#([^"]*)"/g)].map(([, url, href]) => url ?? href);

/** Ids count up from call to call, so two drawings are compared without the numbers. */
const withoutIdNumbers = (svg: string): string => {
  const ids = idsIn(svg);
  return ids.reduce((text, id, index) => text.replaceAll(id, `id-${index}-`), svg);
};

const drawPlain = (team: LogoTeam, variant: LogoVariant = "full"): string =>
  withoutIdNumbers(drawMascot(team, variant));

const BROKEN_VALUE = /NaN|undefined|null|Infinity|\[object/;

const expectSoundMarkup = (svg: string): void => {
  expect(svg).toMatch(/^<svg[^>]*>/);
  expect(svg).not.toMatch(BROKEN_VALUE);
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(parsed.querySelector("parsererror")).toBeNull();
  expect(parsed.querySelectorAll("path").length).toBeGreaterThan(3);
};

describe("drawMascot", () => {
  it.each(VARIANTS)("draws the same %s logo for the same team", (variant) => {
    expect(drawPlain(makeTeam(), variant)).toBe(drawPlain(makeTeam(), variant));
  });

  it("draws a different logo for each variant and in other colors", () => {
    const otherColors = makeTeam({ colors: { primary: "#c8102e", secondary: "#1d1d1f" } });
    const logos = [
      ...VARIANTS.map((variant) => drawPlain(makeTeam(), variant)),
      drawPlain(otherColors),
    ];
    expect(new Set(logos).size).toBe(logos.length);
  });

  it("draws teams without a word for a mascot in many ways", () => {
    const logos = Array.from({ length: 30 }, (_, index) =>
      drawPlain(makeTeam({ id: `ct_${index}` })),
    );
    expect(new Set(logos).size).toBeGreaterThan(25);
  });

  it("puts crossed bats or a ball behind some bears, never at small size", () => {
    const bears = Array.from({ length: 30 }, (_, index) =>
      makeTeam({ id: `ct_${index}`, nickname: "Bears" }),
    );
    expect(new Set(bears.map((team) => drawPlain(team))).size).toBe(3);
    expect(new Set(bears.map((team) => drawPlain(team, "small"))).size).toBe(1);
  });

  it("draws the picked mascot instead of the one in the name", () => {
    const hawks = makeTeam({ nickname: "Hawks" });
    const pickedShark = drawPlain({ ...hawks, mascot: "shark" });
    expect(pickedShark).not.toBe(drawPlain(hawks));
    expect(pickedShark).toBe(drawPlain(makeTeam({ nickname: "Sharks" })));
  });

  it("uses each id once, within a logo and across logos on a page", () => {
    const logos = VARIANTS.flatMap((variant) => [
      drawMascot(makeTeam(), variant),
      drawMascot(makeTeam(), variant),
      drawMascot(makeTeam({ nickname: "Tigers" }), variant),
    ]);
    const ids = logos.flatMap(idsIn);
    expect(ids.length).toBeGreaterThan(logos.length);
    expect(new Set(ids).size).toBe(ids.length);
    for (const svg of logos) expect(idsIn(svg)).toEqual(expect.arrayContaining(referencesIn(svg)));
  });

  it.each([
    ["", ""],
    ["São Paulo", "Águias"],
    ["Zzzleak", "Zzzleak".repeat(6)],
    ["</svg><script>zzzleak()</script>", "\"><img onerror='zzzleak'>&amp;"],
    ["🦊", "123"],
    ["ß", "ﬁ"],
  ])("draws the odd name %j %j without putting it in the markup", (city, nickname) => {
    for (const variant of VARIANTS) {
      const svg = drawMascot(makeTeam({ id: "<zzzleak>", city, nickname }), variant);
      expectSoundMarkup(svg);
      expect(svg).not.toMatch(/zzzleak|script|img|&|São|Águias|🦊|ß|ﬁ/i);
    }
  });

  it("treats a name with accents like the same name without them", () => {
    expect(drawPlain(makeTeam({ nickname: "Ñandú" }))).toBe(
      drawPlain(makeTeam({ nickname: "Nandu" })),
    );
  });
});

describe("MASCOT_OPTIONS", () => {
  it("lists every mascot once, sorted by label", () => {
    const ids = MASCOT_OPTIONS.map(({ id }) => id);
    const labels = MASCOT_OPTIONS.map(({ label }) => label);
    expect(ids).toEqual(
      expect.arrayContaining(["bear", "pickle", "rocket", "ball", "plate", "bat"]),
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual([...labels].sort());
  });

  it("has a picture of its own for every option", () => {
    const pictures = MASCOT_OPTIONS.map(({ id }) => drawPlain(makeTeam({ mascot: id }), "small"));
    expect(new Set(pictures).size).toBe(pictures.length);
  });

  it.each(VARIANTS)("draws every option soundly as %s in extreme colors", (variant) => {
    for (const { id: mascot } of MASCOT_OPTIONS) {
      expectSoundMarkup(drawMascot(makeTeam({ mascot }), variant));
      for (const colors of EXTREME_COLORS) {
        expect(drawMascot(makeTeam({ mascot, colors }), variant)).not.toMatch(BROKEN_VALUE);
      }
    }
  });

  it("draws every pose soundly", () => {
    for (const { words } of Object.values(POSES)) {
      for (const mascot of ["donut", "ball"]) {
        const team = makeTeam({ nickname: `${words[0]}s`, mascot });
        for (const variant of VARIANTS) expectSoundMarkup(drawMascot(team, variant));
      }
    }
  });
});

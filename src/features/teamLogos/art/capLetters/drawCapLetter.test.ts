import { describe, expect, it } from "vitest";

import type { LogoTeam } from "../types";
import { boundsOf } from "./bounds";
import { capColorsFor, CREAM } from "./capColors";
import { composeCap } from "./capPicture";
import { contrast, hueDistance } from "./colorMath";
import { drawCapLetter } from "./index";
import { findNamedObject, initialOf } from "./names";
import { WORD_ENTRIES } from "./objectWords";

const NAVY_RED = { primary: "#0b2a5b", secondary: "#c8102e" };
const COLOR_PAIRS = [
  NAVY_RED,
  { primary: "#000000", secondary: "#000000" },
  { primary: "#ffffff", secondary: "#ffffff" },
  { primary: "#ffd700", secondary: "#0a5c3a" },
  { primary: "not a color", secondary: "" },
];

const teamOf = (city: string, nickname: string, more: Partial<LogoTeam> = {}): LogoTeam => ({
  id: "team-1",
  city,
  nickname,
  colors: NAVY_RED,
  ...more,
});

/** Ids are new on every call, so they are numbered from the start of each picture. */
const draw = (team: LogoTeam): string => {
  const markup = drawCapLetter(team);
  const ids = [...new Set(markup.match(/cap-letter-\d+/g))];
  return markup.replace(/cap-letter-\d+/g, (id) => `id${ids.indexOf(id)}`);
};

const expectCleanMarkup = (markup: string): void => {
  expect(markup).toMatch(/^<svg [^>]*viewBox="0 0 100 100"><g .+<\/g><\/svg>$/);
  expect(markup).not.toMatch(/NaN|undefined|null|Infinity|\[object/);
  for (const tag of markup.split(/(?=<)/)) {
    expect(tag).toMatch(/^<\/?[a-zA-Z]+(?: [\w:-]+="[^"<>&]*")*\/?>$/);
  }
};

describe("a letter on cloth that isn't the cap's color", () => {
  it.each([
    ["home white", "#e9e8e4", "#0b2a5b"],
    ["road gray", "#9ea2a7", "#17181b"],
  ])("can be read on %s, and so can what stands beside it", (_, cloth, letter) => {
    for (const secondary of ["#f2f2f2", "#ffd700", "#0b2a5b", "#c8102e"]) {
      const team = { primary: "#0b2a5b", secondary };
      const colors = capColorsFor(team, false, { cloth, letter });
      expect(colors).toMatchObject({ cap: cloth, letter });
      for (const behind of [letter, cloth]) {
        const standsOut =
          contrast(colors.object, behind) > 1.25 || hueDistance(colors.object, behind) > 0.12;
        expect(standsOut, `${secondary} on ${behind}`).toBe(true);
      }
    }
  });

  it("draws details on a cream object in a dark color, as on the cap", () => {
    const road = { cloth: "#9ea2a7", letter: "#17181b" };
    const colors = capColorsFor({ primary: "#ffd700", secondary: "#000000" }, false, road);
    expect(colors.object).toBe(CREAM);
    expect(colors.creamObject).toBe(true);
    expect(contrast(colors.onObject, colors.object)).toBeGreaterThan(3);
  });

  it("draws every named thing on white without leaking anything", () => {
    for (const { word } of [...WORD_ENTRIES].map(([word]) => ({ word })))
      expectCleanMarkup(
        drawCapLetter(teamOf("Pomona", word), { cloth: "#e9e8e4", letter: "#0b2a5b" }),
      );
  });
});

describe("findNamedObject", () => {
  it.each([
    ["Foxes", "fox"],
    ["Wolves", "wolf"],
    ["Huskies", "husky"],
    ["Tomatoes", "tomato"],
    ["Norsemen", "norseman"],
    ["Mighty Red FALCONS", "falcon"],
    ["Bears Otters", "otter"],
    ["Pickle", "pickle"],
    ["Drônes", "drone"],
  ])("reads %s as %s", (text, word) => {
    expect(findNamedObject(text)?.word).toBe(word);
  });

  it("treats a compound word as its family", () => {
    expect(findNamedObject("Sunfish")?.object).toBe(WORD_ENTRIES.get("fish")?.object);
  });

  it("finds nothing in unknown words, including names of object methods", () => {
    expect(findNamedObject("Zoobles")).toBeUndefined();
    expect(findNamedObject("constructor")).toBeUndefined();
  });
});

describe("initialOf", () => {
  it.each([
    ["Ñandú", "N"],
    ["  9 Mile", "9"],
    ["!!!", undefined],
  ])("reads %s as %s", (text, initial) => {
    expect(initialOf(text)).toBe(initial);
  });
});

describe("capColorsFor", () => {
  it("uses a cream letter on a dark cap and a dark one on a light cap", () => {
    expect(capColorsFor(NAVY_RED)).toMatchObject({
      letter: "#fff6e4",
      object: "#c8102e",
      darkLetter: false,
    });
    const onYellow = capColorsFor({ primary: "#ffd700", secondary: "#0b2a5b" });
    expect(onYellow.darkLetter).toBe(true);
    expect(onYellow.letter).toBe(onYellow.outline);
  });

  it("gives the object another color when the second color would vanish into the cap", () => {
    const { object, cap } = capColorsFor({ primary: "#c8102e", secondary: "#c8102e" });
    expect(object).not.toBe(cap);
  });

  it("draws thin parts in cream where the outline would vanish into the cap", () => {
    expect(capColorsFor({ primary: "#1d1d1f", secondary: "#c8102e" }).onCap).toBe("#fff6e4");
    const onPink = capColorsFor({ primary: "#e45c96", secondary: "#0b2a5b" });
    expect(onPink.onCap).toBe(onPink.outline);
  });

  it("draws badges in the outline color on a cream object", () => {
    const onWhite = capColorsFor({ primary: "#ffffff", secondary: "#ffffff" });
    expect(onWhite.creamObject).toBe(true);
    expect(onWhite.onObject).toBe(onWhite.outline);
    expect(capColorsFor(NAVY_RED).onObject).toBe("#fff6e4");
  });
});

describe("drawCapLetter", () => {
  it("draws the same picture for the same team", () => {
    const team = teamOf("Pomona", "Zoobles");
    expect(draw({ ...team })).toBe(draw(team));
  });

  it("gives unknown names different baseball twists by id", () => {
    const pictures = Array.from({ length: 60 }, (_, index) =>
      draw(teamOf("Pomona", "Zoobles", { id: `team-${index}` })),
    );
    expect(new Set(pictures).size).toBe(8);
  });

  // Each path is a part only that drawing has.
  it.each([
    ["Fresno", "Foxes", "M62 95C30 100"],
    ["Albany", "Wolves", "M4 -26C7 -34"],
    ["Boise", "Bison", "M-29 8C-33 -10"],
    ["Tulsa", "Bulls", "M10 -24C20 -22"],
    ["Fresno", "Owls", "M22 20H78V34H22Z"],
    ["Toledo", "Knights", "M-20 -14C-20 -30"],
    ["Reno", "Rockets", "M0 -50C14 -36"],
    ["Vega", "Voyagers", "M28 20C40 26"],
    ["Juneau", "Otters", "M41 26V60C41 69"],
    ["Titan", "Phantoms", "M20 13C32 7"],
    ["Donut", "Stompers", "M21 15H46C71 15"],
    ["Pickle", "Jugglers", "M2 -46C16 -47"],
    ["Noodle", "Whistlers", "M71 6H75V24"],
    ["Gumbo", "Nibblers", "M-34 -1H34V6H-34Z"],
    ["Boise", "Sharks", "M-5 -32C-4 -42"],
    ["Boise", "Kings", "M-23 6-27 -22"],
    ["Boise", "Tacos", "M-32 6C-32 -12"],
    ["Boise", "Comets", "M-6 14C-30 32"],
    ["Pickle", "Zoobles", "M0 -11C8 -19"],
  ])("draws the %s %s with their own object", (city, nickname, part) => {
    const without = drawCapLetter(teamOf("Pomona", "Zoobles"));
    expect(drawCapLetter(teamOf(city, nickname))).toContain(part);
    expect(without).not.toContain(part);
  });

  it("makes the letter of the city's food and adds the mascot", () => {
    const markup = drawCapLetter(teamOf("Waffle", "Sharks"));
    expect(markup).toContain("M-10 -13H130M-10 -28H130");
    expect(markup).toContain("M-5 -32C-4 -42");
  });

  it("uses the city initial, then the nickname's", () => {
    const pathOf = (city: string, nickname: string): string =>
      draw(teamOf(city, nickname)).replace(/#[0-9a-f]{6}/g, "");
    expect(pathOf("Boise", "Sharks")).toBe(pathOf("Boston", "Sharks"));
    expect(pathOf("", "Sharks")).toBe(pathOf("Salem", "Sharks"));
    expect(pathOf("Boise", "Sharks")).not.toBe(pathOf("Salem", "Sharks"));
  });

  it("keeps the letter whole when a long thing has no left stem to replace", () => {
    const throughMiddle = "M-60 -90H60V4H-60Z";
    expect(drawCapLetter(teamOf("Salem", "Carrots"))).toContain(throughMiddle);
    expect(drawCapLetter(teamOf("Boise", "Carrots"))).not.toContain(throughMiddle);
  });

  it("lets a picked mascot win over the name", () => {
    const picked = teamOf("Waffle", "Kings", { mascot: "shark" });
    expect(draw(picked)).toBe(draw(teamOf("Wabash", "Sharks")));
    const donut = drawCapLetter(teamOf("Boise", "Kings", { mascot: "donut" }));
    expect(donut).toContain("<mask");
    expect(donut).not.toContain("M-23 6-27 -22");
  });

  it("lets the name decide when the picked mascot has no object or says the same", () => {
    const kings = teamOf("Boise", "Kings");
    expect(draw({ ...kings, mascot: "dragon" })).toBe(draw(kings));
    const stompers = teamOf("Donut", "Stompers");
    expect(draw({ ...stompers, mascot: "stomper" })).toBe(draw(stompers));
    expect(draw({ ...stompers, mascot: "donut" })).toBe(draw(stompers));
  });

  it("draws every known word cleanly and inside the box in extreme colors", () => {
    for (const word of WORD_ENTRIES.keys()) {
      for (const colors of COLOR_PAIRS) {
        const team = teamOf("Salem", word, { colors });
        expectCleanMarkup(drawCapLetter(team));
        const { left, top, right, bottom } = boundsOf(composeCap(team).art);
        expect(Math.max(right - left, bottom - top)).toBeGreaterThan(60);
        expect(Math.max(right - left, bottom - top)).toBeLessThan(140);
      }
    }
  });

  it("draws every letter and digit", () => {
    const pictures = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"].map((character) =>
      draw(teamOf(`${character}x`, "Kings")),
    );
    pictures.forEach(expectCleanMarkup);
    expect(new Set(pictures).size).toBe(36);
  });

  it.each(["", "   ", "Ñandú 9", "a".repeat(40), "<script>\"&'", "!!!", "東京", "øæß Łł"])(
    "copes with %j as a name without leaking it",
    (name) => {
      const markups = [teamOf(name, name), teamOf(name, "Foxes"), teamOf("Boise", name)].map(
        (team) => drawCapLetter(team),
      );
      markups.forEach(expectCleanMarkup);
      expect(markups.join("")).not.toMatch(/script|aaaa|ñ|東/i);
    },
  );

  it("never repeats an id, and every reference has its target", () => {
    const team = teamOf("Donut", "Rockets");
    const markup = drawCapLetter(team) + drawCapLetter(team);
    const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    const references = [...markup.matchAll(/url\(#([^)]+)\)/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThan(4);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(references)).toEqual(new Set(ids));
  });
});

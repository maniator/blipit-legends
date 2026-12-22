import type { Drawing } from "../art";
import { bothSides, circle, dots, fill, line, outlined, outlinedLine, place } from "../art";
import { CREAM } from "../capColors";
import { contrast, mix, tint } from "../colorMath";
import { steamPuff } from "./nature";

export const butterPat: Drawing = (colors) => [
  outlined("M-15 -7 3 -13 17 -7V2L-1 9-15 2Z", colors.creamObject ? CREAM : "#fff"),
  fill("M-15 -7-1 -1 17 -7", colors.outline),
];

const marshmallow: Drawing = (colors) => [
  outlined("M-7 -6C-7 -10 7 -10 7 -6V5C7 9-7 9-7 5Z", "#fff"),
  line("M-7 -5C-4 -2 4 -2 7 -5", 1.4, colors.outline),
];

export const marshmallows: Drawing = (colors) => [
  place({ x: -10, y: -3, turn: -14 }, marshmallow(colors)),
  place({ x: 8, y: -3, turn: 16 }, marshmallow(colors)),
  place({ x: -2, y: -12, scale: 0.75 }, steamPuff),
];

export const potLid: Drawing = (colors) => [
  place({ x: -12, y: -16, scale: 0.75 }, steamPuff),
  place({ x: 14, y: -17, scale: 0.75 }, steamPuff),
  place({ x: 0, y: -1, turn: -5 }, [
    outlined(circle(0, -18, 4), CREAM),
    outlined("M-27 2C-26 -20 26 -20 27 2Z", colors.object),
    outlined("M-31 0H31V7H-31Z", colors.object),
  ]),
];

export const noodleBowl: Drawing = (colors) => {
  return [
    bothSides(outlined("M3 -14 21 -47 25 -45 9 -10Z", tint(colors.outline, 0.5))),
    outlinedLine("M-24 16V2C-24 -20 -4 -20 -4 0V12M24 14V2C24 -20 4 -20 4 0V18", 6, colors.object),
    outlinedLine("M-15 24V0C-15 -26 14 -26 14 0V26", 6, colors.object),
  ];
};

export const peeledBanana: Drawing = (colors) => [
  outlined("M-10 4C-12 -14 -10 -28 -4 -38L2 -39C8 -26 11 -12 10 4Z", CREAM),
  bothSides(
    outlined(
      "M2 6C6 -10 16 -14 26 -4 31 2 32 10 31 17 22 8 16 6 12 8 9 13 6 13 2 6Z",
      colors.object,
    ),
  ),
  outlined("M-7 2C-6 -8 6 -8 7 2 6 12 3 17 0 21-3 17-6 12-7 2Z", colors.object),
];

export const tacoShell: Drawing = (colors) => [
  outlined(
    "M-29 0C-33 -6 -29 -11 -26 -12-29 -19 -22 -23 -18 -22-17 -30 -8 -31 -5 -28-2 -34 8 -33 9 -28 15 -31 22 -26 20 -21 27 -21 30 -14 27 -11 33 -8 32 -2 28 0Z",
    mix(colors.object, colors.outline, 0.4),
  ),
  outlined("M-32 6C-32 -12 -20 -23 -2 -23S30 -12 30 6C30 9-32 9-32 6Z", colors.object),
];

export const softPretzel: Drawing = (colors) => [
  place(
    { x: 0, y: -13, scale: 0.98 },
    outlinedLine(
      "M-13 18C-8 9 2 5 5 -4 8 -21 27 -20 26 -3 25 12 13 19 0 19-13 19-25 12-26 -3-27 -20-8 -21-5 -4-2 5 8 9 13 18",
      7.6,
      colors.object,
    ),
  ),
];

export const hamburger: Drawing = (colors) => [
  outlined("M-26 -2H26V3C26 8 20 9 16 9H-16C-20 9-26 8-26 3Z", colors.object),
  outlined("M-29 -9H29V-2H-29Z", mix(colors.object, colors.outline, 0.6)),
  outlined("M-30 -14H30L22 -9 15 -13 8 -7 0 -13-8 -7-15 -13-22 -9Z", "#fff"),
  outlined("M-26 -14C-26 -34 26 -34 26 -14Z", colors.object),
];

export const muffinTop: Drawing = (colors) => [
  outlined(
    "M-25 5C-36 4 -34 -11 -25 -12-24 -26 -10 -32 0 -31 12 -32 24 -24 25 -12 35 -11 35 4 25 5Z",
    colors.object,
  ),
  dots(
    [
      [-13, -16, 3.6],
      [2, -22, 3.6],
      [14, -13, 3.6],
      [-3, -8, 3.6],
      [-21, -4, 3.6],
      [21, -3, 3.6],
    ],
    colors.outline,
  ),
];

/** The stem has the color of the letter where that shows up on the fruit. */
export const leafyStem: Drawing = (colors) => {
  const letterShows = colors.darkLetter && contrast(colors.letter, colors.object) > 1.3;
  const green = letterShows ? colors.letter : tint(colors.outline, 0.22);
  return [
    outlined("M-3 -8C-3 -16 -1 -22 5 -26L10 -22C6 -18 4 -14 4 -8Z", green),
    outlined(
      "M0 -11C8 -19 18 -18 24 -14 19 -9 17 -6 15 -4 18 0 18 5 17 10 9 8 5 5 2 1 1 6-2 10-6 13-8 8-8 4-7 0-13 5-18 6-24 5-22 -1-19 -5-14 -8-17 -11-18 -14-18 -18-10 -18-4 -16 0 -11Z",
      green,
    ),
  ];
};

export const cherry: Drawing = (colors) => [
  line("M2 -16C4 -26 9 -31 17 -34", 3.4, colors.onCap),
  outlined(circle(0, -9, 11.5), colors.object),
  fill("M-6 -12C-5 -16 -2 -17 0 -17-3 -15-4 -13-4 -10Z", "#fff"),
];

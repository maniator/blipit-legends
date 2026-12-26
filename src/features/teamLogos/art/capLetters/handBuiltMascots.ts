import type { Drawing } from "./art";
import {
  bothSides,
  circle,
  croppedTo,
  fill,
  inside,
  outlined,
  outlinedLine,
  place,
  roundTo,
} from "./art";
import { CREAM } from "./capColors";
import { mix, shade, tint } from "./colorMath";
import { baseball } from "./drawings/baseball";
import { knightHelmet } from "./drawings/crownsAndHelmets";
import { otter } from "./drawings/furryHeads";
import { rocket } from "./drawings/longThings";
import { drawLetter, frameLetter } from "./letterFrame";
import { ellipse, NEAR_HALF } from "./letterObject";

/** The tail curls up behind the stem: in front of the foot, it would turn the F into an E. */
export const foxTailF: Drawing = (colors) => {
  // A pale tail on a pale letter would look like part of it.
  const melts = colors.paleObject && !colors.darkLetter;
  const fur = melts ? mix(colors.cap, CREAM, 0.45) : colors.object;
  return [
    outlined("M62 95C30 100 5 88 4 60 3 44 9 31 20 22 21 38 27 49 38 56 50 63 60 70 62 80Z", fur),
    fill("M20 22C9 31 3 44 4 60L11 54 16 60 21 52 27 56 30 50C24 43 21 34 20 22Z", CREAM),
    drawLetter(colors, frameLetter("F", [30, 5, 66, 90])),
  ];
};

export const bisonB: Drawing = (colors) => {
  const frame = frameLetter("B", [14, 27, 70, 70]);
  const x = frame.left + frame.width * 0.47;
  const y = frame.top;
  const wool = mix(colors.darkLetter ? colors.letter : colors.object, colors.outline, 0.62);
  return [
    place(
      { x, y: y + 6 },
      bothSides(outlined("M20 -6C32 -7 38 -14 34 -27 49 -17 47 11 24 11Z", CREAM)),
    ),
    drawLetter(colors, frame),
    place({ x, y }, [
      bothSides(outlined("M23 6C29 3 36 5 39 9 35 14 28 15 22 13Z", colors.letter)),
      outlined(
        "M-29 8C-33 -10 -18 -21 -8 -18-4 -25 8 -25 11 -18 24 -20 33 -8 29 8L22 5 19 14 12 8 7 18 0 10-7 18-12 8-19 14-22 5Z",
        wool,
      ),
    ]),
  ];
};

/** The O is the owl's body. */
export const owlO: Drawing = (colors) => {
  const feathers = colors.object;
  const darkFeathers = shade(feathers, 0.3);
  const beak = mix(feathers, "#ffd34d", 0.75);
  const frame = frameLetter("O", [12, 11, 76, 84]);
  const belly = `50 ${roundTo(frame.toY(-62))}`;
  return [
    place({ x: 50, y: 0 }, bothSides(outlined("M30 40C46 46 46 70 28 84L20 60Z", darkFeathers))),
    place(
      { x: 50, y: 12 },
      bothSides(outlined("M0 2C14 2 26 0 36 -9 40 4 38 16 30 26H0Z", feathers)),
    ),
    drawLetter({ ...colors, darkLetter: false }, frame, { color: feathers }),
    fill("M22 20H78V34H22Z", feathers),
    outlined(`M${belly}C57 40 60 46 60 57S58 78 50 78 40 72 40 57 43 40 ${belly}Z`, CREAM),
    place({ x: 50, y: 34 }, [
      bothSides([
        outlined(circle(14.4, 0, 14), "#fff"),
        fill(circle(13, 0, 8), colors.outline),
        fill(circle(15.6, -2.8, 3), "#fff"),
        outlined("M2 -6C10 -12 22 -15 33 -23 33 -13 30 -6 27 -3 20 -8 10 -7 2 -6Z", darkFeathers),
      ]),
      outlined("M0 -5C6 -2 6 6 0 14-6 6-6 -2 0 -5Z", beak),
    ]),
  ];
};

export const knightT: Drawing = (colors) => {
  const frame = frameLetter("T", [8, 31, 84, 66]);
  return [
    drawLetter(colors, frame),
    place({ x: 47, y: frame.top + 17, scale: 1.02, turn: -3 }, knightHelmet(colors)),
  ];
};

/** The rocket is the stem of the R. */
export const rocketR: Drawing = (colors) => {
  const frame = frameLetter("R", [14, 9, 80, 82]);
  const x = frame.toX(20);
  return [
    croppedTo(`M${roundTo(x)} -20H120V120H${roundTo(x)}Z`, drawLetter(colors, frame)),
    place({ x: x - 1, y: 50, scale: 0.93 }, rocket(colors)),
  ];
};

export const ringedPlanetV: Drawing = (colors) => {
  const ring = outlinedLine(ellipse(45, 11), 6, CREAM);
  const ringSpot = { x: 50, y: 31, turn: -14 };
  return [
    place(ringSpot, ring),
    drawLetter(colors, frameLetter("V", [11, 20, 78, 76])),
    outlined(circle(50, 29, 21), colors.object),
    inside(circle(50, 29, 20.4), [
      fill(
        "M28 20C40 26 58 14 74 18V26C58 22 42 34 28 28ZM28 38C44 42 56 32 74 34V39C58 38 46 48 28 44Z",
        shade(colors.object, 0.28),
      ),
      fill(circle(41, 17, 5, 3), tint(colors.object, 0.6)),
    ]),
    place(ringSpot, inside(NEAR_HALF, ring)),
  ];
};

/** The otter curls into a J and holds a ball. */
export const otterJ: Drawing = (colors) => {
  const paw = outlined("M-4 -8C2 -11 10 -7 11 -1 12 5 5 7 1 4L-6 0Z", colors.object);
  return [
    outlined(
      "M41 26V60C41 69 30 70 28 61 27 55 24 52 18 53 9 54 5 60 7 69 11 86 26 95 43 95 64 95 78 82 78 60V26Z",
      colors.object,
    ),
    fill("M49 40V62C49 70 47 77 40 80 47 84 70 80 70 60V40Z", CREAM),
    place({ x: 59.5, y: 34, scale: 0.98 }, otter(colors)),
    place({ x: 60, y: 58, scale: 0.62, turn: 15 }, baseball),
    place({ x: 44, y: 60 }, paw),
    place({ x: 76, y: 60, mirrored: true }, paw),
  ];
};

export const ghostT: Drawing = (colors) => [
  outlined(
    "M20 13C32 7 68 7 80 13 93 17 97 30 94 44 92 51 84 51 80 46 76 41 71 40 68 42V80C69 87 72 90 76 94 68 97 62 94 59 90 56 95 47 97 43 90 38 96 30 97 24 94 30 89 32 85 32 80V42C29 40 24 41 20 46 16 51 8 51 6 44 3 30 7 17 20 13Z",
    "#fff",
  ),
  place({ x: 50, y: 25 }, [
    bothSides(fill(circle(9.4, 0, 5.6, 8), colors.outline)),
    fill(circle(0, 14, 5.6, 6), colors.outline),
  ]),
];

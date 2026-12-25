import type { Drawing } from "./art";
import { circle, croppedTo, fill, line, outlined, outlinedLine, place, roundTo } from "./art";
import { CREAM } from "./capColors";
import { mix, tint } from "./colorMath";
import { pickle } from "./drawings/longFood";
import { steamPuff } from "./drawings/nature";
import { drawLetter, frameLetter } from "./letterFrame";

const DONUT = "M20 8H46C76 8 93 26 93 50S76 92 46 92H20C11 92 8 88 8 80V20C8 12 11 8 20 8Z";
const DONUT_HOLE = "M38 35H45C57 35 62 41 62 50S57 65 45 65H38Q34 65 34 61V39Q34 35 38 35Z";
const ICING =
  "M21 15H46C71 15 86 30 86 50 86 56 82 57 80 62 78 68 78 72 73 72 68 72 67 77 62 81 57 85 53 79 47 80 41 81 40 86 33 86 27 86 27 80 22 79 14 78 15 72 15 66 15 60 19 57 19 50S14 41 15 34C15 28 14 15 21 15Z";

export const donutD: Drawing = (colors) => {
  const dough = colors.creamObject ? mix(CREAM, colors.outline, 0.25) : mix(CREAM, "#d9954a", 0.62);
  return [
    {
      kind: "bitten",
      path: DONUT,
      bites: [
        [88, 16, 13],
        [72, 8, 8.5],
        [95, 33, 8],
      ],
      art: [outlined(DONUT, dough), fill(ICING, colors.object), line(ICING, 2.4, colors.outline)],
    },
    outlined(DONUT_HOLE, colors.cap),
  ];
};

/** The pickle is the stem of the P. */
export const pickleP: Drawing = (colors) => {
  const frame = frameLetter("P", [17, 7, 76, 86]);
  const x = frame.toX(20);
  const bowlOnly = `M${roundTo(x)} -20H120V${roundTo(frame.toY(-23.5))}H${roundTo(x)}Z`;
  return [
    croppedTo(bowlOnly, drawLetter(colors, frame)),
    place({ x: x + 2.4, y: 50.5, scale: 0.95 }, pickle(colors)),
  ];
};

/** One stem is an I, the other a fork, and two noodles between them finish the N. */
export const noodleN: Drawing = (colors) => {
  const frame = frameLetter("I", [7, 14, 42, 80]);
  const x = frame.toX(19);
  const noodle = (shift: number, startY: number): string => {
    const start = roundTo(x - 9 + shift);
    const over = `${start} 4 ${roundTo(x + 16 + shift * 0.9)} 6 ${roundTo(x + 18 + shift * 0.9)} 22`;
    const down = `${roundTo(x + 22 + shift)} 44 ${44 + shift * 0.8} 72 ${62 + shift * 0.5} ${80 - shift * 0.4}`;
    return `M${start} ${startY}C${over}C${down}`;
  };
  return [
    outlined(
      "M71 6H75V24H79V6H83V24H87V6H91V30C91 38 87 41 84 42V91C84 96 78 96 78 91V42C75 41 71 38 71 30Z",
      tint(colors.outline, 0.55),
    ),
    drawLetter(colors, frame),
    outlinedLine(noodle(0, 30), 8, colors.object),
    outlinedLine(noodle(9, 25), 8, colors.object),
    outlinedLine("M66 78C74 84 92 84 92 74 92 64 72 62 70 72", 8, colors.object),
  ];
};

/** The G is a pot with two handles and a lid. */
export const gumboG: Drawing = (colors) => {
  const frame = frameLetter("G", [14, 43, 72, 54]);
  const handle = outlinedLine("M0 -9H-9C-16 -9-16 9-9 9H0", 6, colors.object);
  return [
    place({ x: frame.left + 2, y: 64 }, handle),
    place({ x: frame.right - 2, y: 64, mirrored: true }, handle),
    drawLetter(colors, frame),
    place({ x: 50, y: frame.top + 3, turn: -4 }, [
      place({ x: -15, y: -17, scale: 0.72 }, steamPuff),
      place({ x: 0, y: -22, scale: 0.72 }, steamPuff),
      place({ x: 16, y: -17, scale: 0.72 }, steamPuff),
      outlined(circle(0, -19, 4.4), CREAM),
      outlined("M-29 1C-28 -21 28 -21 29 1Z", colors.object),
      outlined("M-34 -1H34V6H-34Z", colors.object),
    ]),
  ];
};

import { circle, fill, line, outlined, place, roundTo } from "../art";
import { CREAM } from "../capColors";
import type { LetterObject } from "../letterObject";

export const cannon: LetterObject = {
  letterBox: [10, 4, 74, 78],
  inFront: (colors) =>
    place({ x: 54, y: 72, scale: 1.05 }, [
      outlined(
        "M-34 -7C-34 -17 -26 -18 -20 -17L30 -27 34 -8-16 7C-26 9-34 3-34 -7Z",
        colors.object,
      ),
      outlined("M27 -30 35 -31 39 -7 31 -5Z", colors.object),
      outlined(circle(-8, 8, 14), CREAM),
      fill(circle(-8, 8, 4), colors.outline),
      line("M-8 -4V20M-20 8H4", 2.6, colors.outline),
    ]),
};

const gearOutline = (teeth: number): string => {
  const outline = Array.from({ length: teeth }, (_, index) => {
    const middle = (index * 2 * Math.PI) / teeth;
    const corner = (radius: number, offset: number): string =>
      `${roundTo(radius * Math.sin(middle + offset))} ${roundTo(-radius * Math.cos(middle + offset))}`;
    return [corner(38, -0.2), corner(47, -0.13), corner(47, 0.13), corner(38, 0.2)].join("L");
  });
  return `M${outline.join("L")}Z`;
};

export const gear: LetterObject = {
  letterBox: [19, 18, 62, 66],
  behind: (colors) => place({ x: 50, y: 50 }, outlined(gearOutline(10), colors.object)),
};

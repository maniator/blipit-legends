import { drawFace } from "../parts/face";
import { drawLetter } from "../parts/letter";
import { drawMouth } from "../parts/mouths";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const king: Drawing = (pen, look) => {
  const { colors } = pen;
  const beard = mirrored("50,58 62,54 80,48! 86,66! 79,72 80,86! 70,86 66,100! 58,96 50,110!");
  pen.outline(beard, colors.accent);
  drawFace(pen, look, { shape: mirrored("50,24 72,28 79,46 74,62 62,68 50,68") });

  const moustache =
    "50,64! 60,58 74,64 85,54! 86,68 76,76 60,74 50,69! 40,74 24,76 14,68 15,54! 26,64 40,58";
  pen.outline(moustache, colors.cream);
  pen.inked(mirrored("50,75 57,75! 55,81 50,82"), colors.ink);
  if (!pen.small) {
    pen.brush("36,84 38,92 44,98", 2.2, colors.accentShade);
    pen.brush("64,84 62,92 56,98", 2.2, colors.accentShade);
  }

  const crown = "16,32! 6,0! 27,12! 32,-12! 50,8! 68,-12! 73,12! 94,0! 84,32! 50,37";
  pen.outline(crown, colors.main);
  pen.inside(crown, () => pen.fill("0,-14! 26,-14! 32,40! 0,40!", colors.mainShade));
  pen.outline("15,28! 50,33 85,28! 84,39! 50,44 16,39!", colors.mainLight);
  for (const [x, y] of [
    [6, -1],
    [32, -13],
    [68, -13],
    [94, -1],
  ]) {
    pen.outline(oval(x, y, 4.6), colors.accent);
  }
  pen.inked("50,31! 56,37.6! 50,44! 44,37.6!", colors.accent);
};

export const queen: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.outline(mirrored("50,10 74,16 90,36 90,70 98,92! 78,92 50,88"), colors.accent);
  drawFace(pen, look, {
    mood: "sly",
    ears: false,
    shape: mirrored("50,22 68,26 76,42 74,62 62,80 50,86"),
  });
  pen.outline("50,26! 66,24 80,40! 84,26 70,14 50,12 30,14 16,26 20,40! 34,24", colors.accent);
  drawMouth(pen, "smirk", { x: 50, y: 73, scale: 0.8 });

  const crown = "26,20! 18,-10! 36,2! 50,-20! 64,2! 82,-10! 74,20! 50,24";
  pen.outline(crown, colors.main);
  for (const [x, y] of [
    [18, -11],
    [50, -21],
    [82, -11],
  ]) {
    pen.outline(oval(x, y, 4.4), colors.cream);
  }
  pen.inked("50,4! 56,11! 50,18! 44,11!", colors.accent);
};

export const admiral: Drawing = (pen, look) => {
  const { colors } = pen;
  if (!pen.small) {
    const coat = mirrored("50,84 72,84 96,92 104,114! 50,116");
    pen.outline(coat, colors.main);
    pen.bothSides(() => {
      pen.outline("78,86 92,84 106,92 104,99! 84,97!", colors.gold);
      pen.fill("56,86! 62,86! 56,114! 51,114!", colors.accent);
    });
  }
  drawFace(pen, look);
  pen.outline(
    "50,68! 60,62 72,66 80,54! 88,70 80,88 64,98 50,100 36,98 20,88 12,70 20,54! 28,66 40,62",
    colors.cream,
  );
  pen.inked(mirrored("50,72 60,73! 56,80 50,81"), colors.ink);
  pen.brush("26,76 30,86 38,92", 2.2, colors.creamShade);

  const hat = "50,-8 72,-6 92,4 96,14 84,24! 50,18 16,24! 4,14 8,4 28,-6";
  pen.outline(hat, colors.main);
  pen.inside(hat, () => pen.fill("0,-10! 30,-10! 20,10 22,26! 0,26!", colors.mainShade));
  pen.outline("15,20! 50,14 85,20! 84,32! 50,27 16,32!", colors.accent);

  const visor = "14,32! 50,24 86,32! 78,42 50,37 22,42";
  pen.outline(visor, colors.ink, 0);
  if (look.letter) {
    pen.inked(oval(50, 6, 9), colors.gold);
    drawLetter(pen, look.letter, { x: 50, y: 6, height: 10, fill: colors.ink });
  }
};

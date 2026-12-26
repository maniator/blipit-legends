import { drawGlare, glowingIris } from "../parts/eyes";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";
import { drawSnout } from "./snout";

export const wildcat: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("60,24! 72,2! 88,-4! 92,18 90,38!", colors.main);
    pen.fill("72,22! 78,10! 85,6! 86,20 83,30!", colors.accent);
  });

  const head = mirrored(
    "50,18 62,18 78,24 88,38 100,50! 90,54 97,66! 84,67 84,80! 72,78 62,92 50,95",
  );
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 36,0! 22,24 18,50 28,74 46,100! 0,100!", colors.mainShade);
    pen.bothSides(() => pen.fill("60,74! 74,62 100,60! 100,100! 50,100! 50,86!", colors.cream));
    pen.fill("0,60! 26,62 40,74! 50,90! 50,100! 0,100!", colors.creamShade);
  });
  pen.fill("50,20! 54,28 52,40 50,46! 48,40 46,28", colors.mainShade);
  pen.bothSides(() => {
    drawGlare(pen, { x: 55, y: 48, scale: 1.22, turn: -6, iris: glowingIris(colors) });
    pen.brush("52,43 64,35 84,27", 5);
    if (!pen.small) {
      pen.brush("90,46 82,48 76,52", 2.2);
      pen.brush("88,60 81,60 75,62", 2.2);
    }
  });
  drawSnout(pen, { y: 63, stretch: 1.05 });
  if (!pen.small) {
    pen.bothSides(() => {
      pen.tube("72,68 86,68 104,74", 1.3, colors.ink, 0);
      pen.tube("71,71 84,75 98,84", 1.3, colors.ink, 0);
    });
  }
};

export const lynx: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("60,28! 68,8! 78,-4! 84,-22! 88,-4! 92,16 88,40!", colors.main);
    pen.fill("77,-1! 84,-22! 88,-2! 83,3!", colors.ink);
    pen.fill("71,24! 77,8! 83,8! 83,26!", colors.cream);
  });

  const head = mirrored(
    "50,20 64,20 80,28 86,42 90,58 98,74! 88,73 90,88! 79,82 74,96! 64,88 50,92",
  );
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 36,0! 24,28 20,50 28,74 46,100! 0,100!", colors.mainShade);
    pen.bothSides(() => pen.fill("58,64! 72,58 92,60! 102,76! 74,104! 50,100!", colors.cream));
    pen.fill("0,58! 24,58 40,64! 38,84 50,100! 0,104!", colors.creamShade);
    pen.bothSides(() => {
      pen.brush("82,62 88,70 92,74", 3);
      pen.brush("76,68 80,78 84,84", 3);
    });
    if (!pen.small) {
      pen.bothSides(() => {
        for (const [x, y] of [
          [58, 28],
          [66, 31],
          [74, 37],
        ]) {
          pen.fill(oval(x, y, 2, 1.6), colors.mainShade);
        }
      });
    }
  });
  pen.bothSides(() => {
    drawGlare(pen, { x: 56, y: 48, scale: 1.1, iris: glowingIris(colors) });
    pen.brush("54,42 64,37 78,36", 4);
  });
  drawSnout(pen, { y: 62, open: false });
  pen.brush("38,76 50,72 62,76", 2.6);
};
